
import { NextResponse } from "next/server";
import { getGroqClient } from "@/lib/groq";

export async function GET() {
  try {
    const groq = getGroqClient();

    const completion = await groq.chat.completions.create({
      model: "openai/gpt-oss-120b",
      messages: [
        {
          role: "system",
          content: "You are the AI assistant for MemoraCX."
        },
        {
          role: "user",
          content: "Introduce yourself in one short sentence."
        }
      ],
      temperature: 0.5,
      max_completion_tokens: 100,
    });

    return NextResponse.json({
      success: true,
      message: completion.choices[0]?.message?.content,
      model: completion.model,
    });
  } catch (error: unknown) {
    const details =
      error instanceof Error ? error.message : String(error);

    console.error("GROQ ERROR:", error);

    return NextResponse.json(
      {
        success: false,
        error: details,
      },
      { status: 500 }
    );
  }
}
