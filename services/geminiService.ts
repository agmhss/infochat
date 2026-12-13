/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import { GoogleGenAI, Modality } from "@google/genai";
import { Message, ComplexityLevel, VisualStyle, ResearchResult, SearchResultItem, Language } from "../types";

// Create a fresh client for every request to ensure the latest API key from process.env.GEMINI_API_KEY is used
const getAi = () => {
  return new GoogleGenAI({ 
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      }
    }
  });
};

// Compliant models from skill guidelines
const TEXT_MODEL = 'gemini-1.5-pro'; // For complex research
const IMAGE_MODEL = 'gemini-1.5-flash'; // Reliable fallback
const EDIT_MODEL = 'gemini-1.5-flash';
const TTS_MODEL = 'gemini-1.5-pro';
const CHAT_IMAGE_MODEL = 'gemini-1.5-flash'; 

// Fallback chain for the Chat Assistant to handle high traffic and quota limits
// Using a wide variety of models to ensure maximum availability on the free tier
const CHAT_MODELS = [
  'gemini-2.0-flash',             
  'gemini-1.5-flash',             
  'gemini-1.5-flash-latest',      
  'gemini-1.5-flash-8b',          
  'gemini-2.0-flash-lite-preview-02-05', 
  'gemini-2.0-pro-exp-02-05',     
  'gemini-3-flash-preview',       
  'gemini-exp-1206',              
  'gemini-1.5-pro',               
  'gemini-1.5-pro-latest',
  'gemini-2.0-flash-exp',
  'gemini-2.0-flash-thinking-exp-01-21',
  'gemini-1.5-pro-002',
  'gemini-1.5-flash-002',
];

const TEXT_MODELS = ['gemini-2.0-flash', 'gemini-1.5-flash', 'gemini-1.5-flash-latest', 'gemini-3-flash-preview', 'gemini-1.5-pro', 'gemini-1.5-pro-latest'];
const IMAGE_MODELS = ['gemini-2.0-flash', 'gemini-1.5-flash', 'gemini-1.5-flash-latest', 'gemini-3-flash-preview', 'gemini-1.5-pro'];

const DEFAULT_MAX_RETRIES = 5;

// Helper to try models in sequence if one is exhausted or unavailable
async function withModelFallback<T>(fn: (model: string) => Promise<T>, models: string[]): Promise<T> {
  let lastError: any;
  for (const model of models) {
    try {
      return await fn(model);
    } catch (error: any) {
      lastError = error;
      
      // Robust error detection for both string messages and nested ApiError objects
      let rawMsg = String(error.message || "").toLowerCase();
      let errStatus = String(error.status || "").toLowerCase();
      let errCode = error.code || (error.error?.code);
      
      // Deep JSON parsing helper
      const extractDeepError = (item: any): { code?: number, status?: string, message?: string } => {
        if (!item) return {};
        if (typeof item === 'string' && item.includes('{')) {
          try {
            const startIdx = item.indexOf('{');
            const endIdx = item.lastIndexOf('}') + 1;
            const parsed = JSON.parse(item.substring(startIdx, endIdx));
            return extractDeepError(parsed.error || parsed);
          } catch(e) { return { message: item }; }
        }
        if (typeof item === 'object') {
          const inner = item.error || item;
          const deep = (inner.message && typeof inner.message === 'string' && inner.message.includes('{')) 
            ? extractDeepError(inner.message) 
            : {};
          return {
            code: deep.code || inner.code,
            status: String(deep.status || inner.status || "").toLowerCase(),
            message: String(deep.message || inner.message || "").toLowerCase()
          };
        }
        return { message: String(item) };
      };

      const deep = extractDeepError(error);
      if (deep.code) errCode = deep.code;
      if (deep.status) errStatus = deep.status;
      const combinedMsg = (rawMsg + " " + (deep.message || "")).toLowerCase();
      
      const isQuota = 
        errCode === 429 ||
        errStatus === "resource_exhausted" ||
        combinedMsg.includes("429") || 
        combinedMsg.includes("quota") || 
        combinedMsg.includes("limit") || 
        combinedMsg.includes("daily_limit_or_cooldown") ||
        combinedMsg.includes("too many requests") ||
        combinedMsg.includes("exhausted");

      const isModelUnavailable = 
        errCode === 404 ||
        errCode === 501 ||
        errStatus === "not_found" ||
        errStatus === "unimplemented" ||
        combinedMsg.includes("404") || 
        combinedMsg.includes("not found") || 
        combinedMsg.includes("not supported") || 
        combinedMsg.includes("no such model") ||
        combinedMsg.includes("not_found") ||
        combinedMsg.includes("unsupported_model");
      
      if (isQuota || isModelUnavailable) {
        console.warn(`[Fallback] Model ${model} ${isModelUnavailable ? 'unavailable' : 'exhausted'}. Code: ${errCode}, Status: ${errStatus}`);
        // If it's a quota error, wait a tiny bit
        if (isQuota) {
          await new Promise(resolve => setTimeout(resolve, 300));
        }
        continue;
      }
      throw error; // Rethrow critical non-model errors immediately
    }
  }
  const exhaustedError = new Error("DAILY_LIMIT_OR_COOLDOWN");
  (exhaustedError as any).code = 429;
  (exhaustedError as any).status = "RESOURCE_EXHAUSTED";
  throw exhaustedError;
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries = DEFAULT_MAX_RETRIES): Promise<T> {
  let lastError: any;
  for (let i = 0; i < maxRetries; i++) {
    try {
      return await fn();
    } catch (error: any) {
      lastError = error;
      
      const errorMessage = String(error.message || "").toLowerCase();
      const errCode = error.code || (error.error?.code);
      const errStatus = String(error.status || "");

      const isQuotaError = 
        errCode === 429 || 
        errStatus === "RESOURCE_EXHAUSTED" ||
        errorMessage.includes("429") || 
        errorMessage.includes("resource_exhausted");

      const isRetryable = 
        errCode === 503 || 
        errCode === 504 ||
        errStatus === "UNAVAILABLE" || 
        errStatus === "DEADLINE_EXCEEDED" ||
        errorMessage.includes("503") || 
        errorMessage.includes("504") ||
        isQuotaError;
        
      if (isRetryable && i < maxRetries - 1) {
        let delay = Math.pow(2, i) * 1000 + Math.random() * 1000;
        
        const retryMatch = errorMessage.match(/retry in ([\d.]+)s/i);
        if (retryMatch && retryMatch[1]) {
          const waitSeconds = parseFloat(retryMatch[1]);
          // If the wait is too long (e.g., > 10s), we should probably let withModelFallback 
          // try a different model instead of keeping the user waiting here.
          if (waitSeconds > 10) {
            console.log(`Gemini API suggests long wait (${waitSeconds}s), throwing for model fallback...`);
            throw error; 
          }
          delay = (waitSeconds + 0.5) * 1000;
        } else if (isQuotaError) {
          delay = Math.pow(1.5, i) * 5000 + Math.random() * 2000;
        }

        console.log(`Gemini API busy (attempt ${i + 1}/${maxRetries}), retrying in ${Math.round(delay)}ms...`);
        await new Promise(resolve => setTimeout(resolve, delay));
        continue;
      }
      
      if (isQuotaError) {
        const customError = new Error("DAILY_LIMIT_OR_COOLDOWN");
        (customError as any).originalError = error;
        (customError as any).code = 429;
        throw customError;
      }
      
      throw error;
    }
  }
  throw lastError;
}

const getLevelInstruction = (level: ComplexityLevel): string => {
  switch (level) {
    case 'Elementary':
      return "Target Audience: Elementary School (Ages 6-10). Style: Bright, simple, fun. Use large clear icons and very minimal text labels.";
    case 'High School':
      return "Target Audience: High School. Style: Standard Textbook. Clean lines, clear labels, accurate maps or diagrams. Avoid cartoony elements.";
    case 'College':
      return "Target Audience: University. Style: Academic Journal. High detail, data-rich, precise cross-sections or complex schematics.";
    case 'Expert':
      return "Target Audience: Industry Expert. Style: Technical Blueprint/Schematic. Extremely dense detail, monochrome or technical coloring, precise annotations.";
    default:
      return "Target Audience: General Public. Style: Clear and engaging.";
  }
};

const getStyleInstruction = (style: VisualStyle): string => {
  switch (style) {
    case 'Minimalist': return "Aesthetic: Bauhaus Minimalist. Flat vector art, limited color palette (2-3 colors), reliance on negative space and simple geometric shapes.";
    case 'Realistic': return "Aesthetic: Photorealistic Composite. Cinematic lighting, 8k resolution, highly detailed textures. Looks like a photograph.";
    case 'Cartoon': return "Aesthetic: Educational Comic. Vibrant colors, thick outlines, expressive cel-shaded style.";
    case 'Vintage': return "Aesthetic: 19th Century Scientific Lithograph. Engraving style, sepia tones, textured paper background, fine hatch lines.";
    case 'Futuristic': return "Aesthetic: Cyberpunk HUD. Glowing neon blue/cyan lines on dark background, holographic data visualization, 3D wireframes.";
    case '3D Render': return "Aesthetic: 3D Isometric Render. Claymorphism or high-gloss plastic texture, studio lighting, soft shadows, looks like a physical model.";
    case 'Sketch': return "Aesthetic: Da Vinci Notebook. Ink on parchment sketch, handwritten annotations style, rough but accurate lines.";
    default: return "Aesthetic: High-quality digital scientific illustration. Clean, modern, highly detailed.";
  }
};

export const researchTopicForPrompt = async (
  topic: string, 
  level: ComplexityLevel, 
  style: VisualStyle,
  language: Language
): Promise<ResearchResult> => {
  
  const levelInstr = getLevelInstruction(level);
  const styleInstr = getStyleInstruction(style);

  const systemPrompt = `
    You are an expert visual researcher.
    Your goal is to research the topic: "${topic}" and create a plan for an infographic.
    
    **IMPORTANT: Use the Google Search tool to find the most accurate, up-to-date information about this topic.**
    
    Context:
    ${levelInstr}
    ${styleInstr}
    Language: ${language}
    
    Please provide your response in the following format EXACTLY:
    
    FACTS:
    - [Fact 1]
    - [Fact 2]
    - [Fact 3]
    
    IMAGE_PROMPT:
    [A highly detailed image generation prompt describing the visual composition, colors, and layout for the infographic. Do not include citations in the prompt.]
  `;

  return await withModelFallback(async (modelName) => {
    const response = await withRetry(() => getAi().models.generateContent({
      model: modelName,
      contents: systemPrompt,
      config: {
        tools: [{ googleSearch: {} }],
      },
    }));

    const text = response.text || "";
    
    // Parse Facts
    const factsMatch = text.match(/FACTS:\s*([\s\S]*?)(?=IMAGE_PROMPT:|$)/i);
    const factsRaw = factsMatch ? factsMatch[1].trim() : "";
    const facts = factsRaw.split('\n')
      .map(f => f.replace(/^-\s*/, '').trim())
      .filter(f => f.length > 0)
      .slice(0, 5);

    // Parse Prompt
    const promptMatch = text.match(/IMAGE_PROMPT:\s*([\s\S]*?)$/i);
    const imagePrompt = promptMatch ? promptMatch[1].trim() : `Create a detailed infographic about ${topic}. ${levelInstr} ${styleInstr}`;

    // Extract Grounding (Search Results)
    const searchResults: SearchResultItem[] = [];
    const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks;
    
    if (chunks) {
      chunks.forEach(chunk => {
        if (chunk.web?.uri && chunk.web?.title) {
          searchResults.push({
            title: chunk.web.title,
            url: chunk.web.uri
          });
        }
      });
    }

    // Remove duplicates based on URL
    const uniqueResults = Array.from(new Map(searchResults.map(item => [item.url, item])).values());

    return {
      imagePrompt: imagePrompt,
      facts: facts,
      searchResults: uniqueResults
    };
  }, TEXT_MODELS);
};

export const generateInfographicImage = async (prompt: string): Promise<string> => {
  return await withModelFallback(async (modelName) => {
    const response = await withRetry(() => getAi().models.generateContent({
      model: modelName,
      contents: {
        parts: [{ text: prompt }]
      },
      config: {
        responseModalities: [Modality.IMAGE],
      }
    }));

    const part = response.candidates?.[0]?.content?.parts?.find(p => p.inlineData);
    if (part && part.inlineData && part.inlineData.data) {
      return `data:image/png;base64,${part.inlineData.data}`;
    }
    throw new Error("Failed to generate image");
  }, IMAGE_MODELS);
};

export const editInfographicImage = async (currentImageBase64: string, editInstruction: string): Promise<string> => {
  const cleanBase64 = currentImageBase64.replace(/^data:image\/(png|jpeg|jpg);base64,/, '');
  
  return await withModelFallback(async (modelName) => {
    const response = await withRetry(() => getAi().models.generateContent({
      model: modelName,
      contents: {
        parts: [
           { inlineData: { mimeType: 'image/jpeg', data: cleanBase64 } },
           { text: editInstruction }
        ]
      },
      config: {
        responseModalities: [Modality.IMAGE],
      }
    }));
    
    const part = response.candidates?.[0]?.content?.parts?.find(p => p.inlineData);
    if (part && part.inlineData && part.inlineData.data) {
      return `data:image/png;base64,${part.inlineData.data}`;
    }
    throw new Error("Failed to edit image");
  }, IMAGE_MODELS);
};

function parseImageDataUrl(dataUrl: string): { mimeType: string, data: string } {
  if (!dataUrl) return { mimeType: 'image/jpeg', data: '' };
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9+\-+.]+);base64,(.*)$/s);
  if (match) {
    return { mimeType: match[1], data: match[2].trim() };
  }
  const cleanData = dataUrl.replace(/^data:image\/[^;]+;base64,/, '').trim();
  return { mimeType: 'image/jpeg', data: cleanData };
}

export const chatWithAIStreaming = async (
  messages: Message[], 
  language: 'English' | 'Tamil',
  onChunk: (text: string) => void
): Promise<{ fullText: string, imagePrompt?: string }> => {
  return await withModelFallback(async (modelName) => {
    const history = messages.slice(0, -1).map(msg => {
      const role = msg.role === 'model' ? 'model' : 'user';
      if (msg.role === 'user' && msg.userImage) {
        const { mimeType, data } = parseImageDataUrl(msg.userImage);
        return {
          role,
          parts: [
            { text: msg.content || (language === 'Tamil' ? "படம் வழங்கப்பட்டுள்ளது." : "Image provided.") },
            { inlineData: { mimeType, data } }
          ]
        };
      }
      return {
        role,
        parts: [{ text: msg.content || "" }]
      };
    });

    const chat = getAi().chats.create({
      model: modelName,
      history,
      config: {
        systemInstruction: `You are the GTK AI Assistant, a high-performance educational agent. 
        Language: ${language}. ALWAYS respond in ${language}. 
        
        VISUAL & ANALYTICAL CAPABILITIES:
        1. OCR & PROBLEM SOLVING: If the user provides an image, perform OCR and solve. For Math: Use LaTeX ($ and $$).
        2. DIAGRAMS: Use Mermaid.js syntax inside \`\`\`mermaid blocks.
        3. PICTURES: If helpful, add [IMAGE_PROMPT: description] at the VERY END.
        4. MATH FORMATTING: ALWAYS use LaTeX for math.
        
        Be lightning fast, accurate, and supportive. If asked about your capabilities, provide valid examples.`,
      },
    });

    const lastMessage = messages[messages.length - 1];
    let sendValue: any = lastMessage.content;

    // Handle image upload from user
    if (lastMessage.role === 'user' && lastMessage.userImage) {
      const { mimeType, data } = parseImageDataUrl(lastMessage.userImage);
      sendValue = [
        { text: lastMessage.content || (language === 'Tamil' ? "தயவுசெய்து இந்தப் படத்தைப் பகுப்பாய்வு செய்யுங்கள்." : "Please analyze this image.") },
        { inlineData: { mimeType, data } }
      ];
    }

    const stream = await withRetry(() => chat.sendMessageStream({ message: sendValue }), 3);
    
    let fullText = "";
    try {
      for await (const chunk of stream) {
        const chunkText = chunk.text || "";
        fullText += chunkText;
        // Filter out the image prompt from the stream to keep UI clean
        // We don't trim here because it breaks spaces between stream chunks
        const cleanedChunk = chunkText.replace(/\[IMAGE_PROMPT:.*?\]/gi, '');
        if (cleanedChunk || chunkText === "") {
          onChunk(cleanedChunk);
        }
      }
    } catch (streamError) {
      console.error("Stream interrupted:", streamError);
      // If the stream breaks mid-way, we might not be able to fallback safely
      // without duplicating text, so we just throw if we've already started.
      if (fullText.length > 20) throw streamError;
      throw streamError; // Still throw to allow model fallback if at very start
    }

    let imagePrompt: string | undefined;
    const imagePromptMatch = fullText.match(/\[IMAGE_PROMPT:\s*(.*?)\]/i);
    if (imagePromptMatch) {
      imagePrompt = imagePromptMatch[1].trim();
    }

    const cleanedFullText = fullText.replace(/\[IMAGE_PROMPT:.*?\]/gi, '').trim();
    return { fullText: cleanedFullText, imagePrompt };
  }, CHAT_MODELS);
};

export const chatWithAI = async (messages: Message[], language: 'English' | 'Tamil'): Promise<{ text: string, imagePrompt?: string }> => {
  return await withModelFallback(async (modelName) => {
    const history = messages.slice(0, -1).map(msg => {
      const role = msg.role === 'model' ? 'model' : 'user';
      if (msg.role === 'user' && msg.userImage) {
        const { mimeType, data } = parseImageDataUrl(msg.userImage);
        return {
          role,
          parts: [
            { text: msg.content || (language === 'Tamil' ? "படம் வழங்கப்பட்டுள்ளது." : "Image provided.") },
            { inlineData: { mimeType, data } }
          ]
        };
      }
      return {
        role,
        parts: [{ text: msg.content || "" }]
      };
    });

    const chat = getAi().chats.create({
      model: modelName,
      history,
      config: {
        systemInstruction: `You are the GTK AI Assistant. You are a helpful, respectful, and safe educational assistant for students and teachers of GTK. 
        The user has selected the language: ${language}. 
        ALWAYS respond in ${language}. If the language is Tamil, use clear and proper Tamil script. 
        
        VISUAL & ANALYTICAL CAPABILITIES:
        1. OCR & PROBLEM SOLVING: If the user provides an image, perform OCR and solve. For Math: Use LaTeX ($ and $$).
        2. DIAGRAMS: Use Mermaid.js syntax inside \`\`\`mermaid blocks. Ensure syntax is valid (e.g. "graph TD; A-->B;").
        3. PICTURES: If helpful, add [IMAGE_PROMPT: description] at the VERY END.
        4. MATH FORMATTING: ALWAYS use LaTeX for math. Inline: $E=mc^2$. Block: $$a^2 + b^2 = c^2$$.
        
        Provide clear, concise, and informative answers. If asked about your capabilities, provide valid examples.`,
      },
    });

    const lastMessage = messages[messages.length - 1];
    let sendValue: any = lastMessage.content;

    // Handle image upload from user
    if (lastMessage.role === 'user' && lastMessage.userImage) {
      const { mimeType, data } = parseImageDataUrl(lastMessage.userImage);
      sendValue = [
        { text: lastMessage.content || (language === 'Tamil' ? "தயவுசெய்து இந்தப் படத்தைப் பகுப்பாய்வு செய்யுங்கள்." : "Please analyze this image.") },
        { inlineData: { mimeType, data } }
      ];
    }

    const response = await withRetry(() => chat.sendMessage({ message: sendValue }));
    const text = response.text || "";
    
    let imagePrompt: string | undefined;
    const imagePromptMatch = text.match(/\[IMAGE_PROMPT:\s*(.*?)\]/i);
    if (imagePromptMatch) {
      imagePrompt = imagePromptMatch[1].trim();
    }

    // Clean up the text by removing the tag
    const cleanedText = text.replace(/\[IMAGE_PROMPT:.*?\]/gi, '').trim();

    return { 
      text: cleanedText || (language === 'Tamil' ? "மன்னிக்கவும், என்னால் பதில் அளிக்க முடியவில்லை." : "I'm sorry, I couldn't generate a response."),
      imagePrompt 
    };
  }, CHAT_MODELS);
};

export const generateSpeech = async (text: string, language: 'English' | 'Tamil'): Promise<string> => {
  const prefix = language === 'Tamil' ? "தெளிவாக பேசு: " : "Speak clearly: ";
  
  return await withModelFallback(async (modelName) => {
    const response = await withRetry(() => getAi().models.generateContent({
      model: modelName,
      contents: [{ parts: [{ text: `${prefix}${text}` }] }],
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: 'Kore' },
          },
        },
      },
    }));

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (base64Audio) {
      return base64Audio;
    }
    throw new Error("Failed to generate speech");
  }, TEXT_MODELS); // TTS also often works on text models or pro models
};

export const generateChatImage = async (prompt: string): Promise<string> => {
  return await withModelFallback(async (modelName) => {
    const response = await withRetry(() => getAi().models.generateContent({
      model: modelName,
      contents: {
        parts: [{ text: prompt }]
      },
      config: {
        responseModalities: [Modality.IMAGE],
      }
    }));

    const part = response.candidates?.[0]?.content?.parts?.find(p => p.inlineData);
    if (part && part.inlineData && part.inlineData.data) {
      return `data:image/png;base64,${part.inlineData.data}`;
    }
    throw new Error("Failed to generate chat image");
  }, IMAGE_MODELS);
};

