import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import dotenv from "dotenv";
import { 
  researchTopicForPrompt, 
  generateInfographicImage, 
  editInfographicImage,
  chatWithAI,
  chatWithAIStreaming,
  generateSpeech,
  generateChatImage
} from "./services/geminiService";
import {
  sanitizeCirculars,
  validateSchoolBuddyRequest
} from "./services/schoolBuddyUtils";

dotenv.config();

const DEFAULT_SCHOOL_APPS_SCRIPT_URL =
  "https://script.google.com/macros/s/AKfycbzfSILaIfa-mtYfusCtSDSb2D2NOYL_gWnd-tTI2pLjWE5dbswQUrRgkE7XJ_vjTPed/exec";

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '50mb' }));
  app.use(express.urlencoded({ limit: '50mb', extended: true }));

  // Streaming Chat API
  app.post("/api/chat/stream", async (req, res) => {
    try {
      const { messages, language } = req.body;
      
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');

      const { fullText, imagePrompt } = await chatWithAIStreaming(
        messages, 
        language || 'English',
        (chunk) => {
          res.write(`data: ${JSON.stringify({ chunk })}\n\n`);
        }
      );

      let image: string | undefined;
      let visualError: string | undefined;
      if (imagePrompt) {
        try {
          image = await generateChatImage(imagePrompt);
        } catch (imgErr: any) {
          console.error("Image Gen within Stream failed:", imgErr);
          const errMsg = imgErr.message || "";
          if (errMsg.includes("429") || errMsg.includes("quota") || errMsg === "DAILY_LIMIT_OR_COOLDOWN") {
            visualError = "VISUAL_QUOTA_EXCEEDED";
          }
        }
      }

      res.write(`data: ${JSON.stringify({ done: true, fullText, image, visualError })}\n\n`);
      res.end();
    } catch (error: any) {
      console.error("Stream Chat Error:", error);
      const errMsg = error.message || "";
      if (errMsg.includes("429") || errMsg.includes("quota") || errMsg === "DAILY_LIMIT_OR_COOLDOWN") {
        res.write(`data: ${JSON.stringify({ error: "LIMIT" })}\n\n`);
      } else {
        res.write(`data: ${JSON.stringify({ error: "ERROR" })}\n\n`);
      }
      res.end();
    }
  });

  // API Routes
  app.post("/api/research", async (req, res) => {
    try {
      const { topic, level, style, language } = req.body;
      const result = await researchTopicForPrompt(topic, level, style, language);
      res.json(result);
    } catch (error: any) {
      console.error("Research Error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/generate", async (req, res) => {
    try {
      const { prompt } = req.body;
      const image = await generateInfographicImage(prompt);
      res.json({ image });
    } catch (error: any) {
      console.error("Generate Error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/edit", async (req, res) => {
    try {
      const { image, instruction } = req.body;
      const result = await editInfographicImage(image, instruction);
      res.json({ image: result });
    } catch (error: any) {
      console.error("Edit Error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/chat", async (req, res) => {
    try {
      const { messages, language } = req.body;
      const { text, imagePrompt } = await chatWithAI(messages, language || 'English');
      
      let image: string | undefined;
      let visualError: string | undefined;
      if (imagePrompt) {
        try {
          image = await generateChatImage(imagePrompt);
        } catch (imgErr: any) {
          console.error("Image Gen within Chat failed:", imgErr);
          const errMsg = imgErr.message || "";
          if (errMsg.includes("429") || errMsg.includes("quota") || errMsg === "DAILY_LIMIT_OR_COOLDOWN") {
            visualError = "VISUAL_QUOTA_EXCEEDED";
          }
        }
      }

      res.json({ response: text, image, visualError });
    } catch (error: any) {
      console.error("Chat Error:", error);
      const errMsg = error.message || "";
      if (errMsg.includes("429") || errMsg.includes("quota") || errMsg === "DAILY_LIMIT_OR_COOLDOWN") {
        return res.status(429).json({ error: "The AI is currently at maximum capacity. Please try again in a few minutes." });
      }
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/tts", async (req, res) => {
    try {
      const { text, language } = req.body;
      const audio = await generateSpeech(text, language || 'English');
      res.json({ audio });
    } catch (error: any) {
      console.error("TTS Error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // AGMHSS Circulars, Exam Schedules & Daily Student News proxy
  app.post("/api/school-buddy", async (req, res) => {
    const validated = validateSchoolBuddyRequest(req.body);
    if ("error" in validated) {
      return res.status(400).json({ ok: false, error: validated.error });
    }

    const endpointUrl =
      (process.env.SCHOOL_APPS_SCRIPT_URL || "").trim() || DEFAULT_SCHOOL_APPS_SCRIPT_URL;

    let parsedEndpoint: URL;
    try {
      parsedEndpoint = new URL(endpointUrl);
      if (parsedEndpoint.protocol !== "https:") {
        throw new Error("Invalid protocol");
      }
    } catch {
      return res.status(500).json({ ok: false, error: "School news service URL is misconfigured." });
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 90000);

    try {
      const upstream = await fetch(parsedEndpoint.toString(), {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({
          action: "ask",
          question: validated.question,
          lang: validated.lang,
          history: validated.history,
        }),
        redirect: "follow",
        signal: controller.signal,
      });

      const rawText = await upstream.text();
      let data: any;
      try {
        data = JSON.parse(rawText);
      } catch {
        return res.status(502).json({
          ok: false,
          error: "Unable to parse response from the school news service.",
        });
      }

      if (!upstream.ok || !data?.ok) {
        return res.status(502).json({
          ok: false,
          error: typeof data?.error === "string" ? data.error : "School service returned an error.",
        });
      }

      const answer = typeof data.answer === "string" ? data.answer : "No answer received.";
      const circulars = sanitizeCirculars(data.circulars);
      return res.json({ ok: true, answer, circulars });
    } catch (err: any) {
      const isAbort = err?.name === "AbortError";
      console.error("School Buddy Proxy Error:", err);
      return res.status(isAbort ? 504 : 502).json({
        ok: false,
        error: isAbort
          ? "The school news service took too long to respond. Please try again."
          : "Could not reach the school news service right now.",
      });
    } finally {
      clearTimeout(timer);
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*all', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server started in ${process.env.NODE_ENV || 'development'} mode`);
    console.log(`Server running on port ${PORT}`);
  });
}

startServer().catch(err => {
  console.error("Failed to start server:", err);
});
