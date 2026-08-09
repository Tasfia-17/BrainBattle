import { NextRequest, NextResponse } from 'next/server'
import type { Question } from '@/types/game'

const OPENROUTER_API = 'https://openrouter.ai/api/v1/chat/completions'

export async function POST(req: NextRequest) {
  const { category, difficulty, previousQuestions = [] } = await req.json()

  const apiKey = process.env.OPENROUTER_API_KEY
  if (!apiKey) {
    return NextResponse.json({ error: 'OPENROUTER_API_KEY not set' }, { status: 500 })
  }

  const avoidList = previousQuestions.slice(-5).join(', ')
  const avoidClause = avoidList ? `Do NOT repeat these topics: ${avoidList}.` : ''

  const prompt = `You are the AI host of BrainBattle, a fast-paced realtime quiz game show.

Generate ONE trivia question for a live game show. Return ONLY valid JSON, no markdown.

Requirements:
- Category: ${category || 'General Knowledge'}
- Difficulty: ${difficulty || 'medium'}
- Exactly 4 answer options (A, B, C, D)
- Fun, engaging, and unambiguous
- Include a short witty host comment (max 12 words) that reveals personality
${avoidClause}

Return this exact JSON shape:
{
  "text": "question text here?",
  "options": ["Option A", "Option B", "Option C", "Option D"],
  "correctIndex": 0,
  "category": "${category || 'General Knowledge'}",
  "difficulty": "${difficulty || 'medium'}",
  "timeLimit": 20,
  "hostComment": "Witty host comment here!"
}`

  try {
    const res = await fetch(OPENROUTER_API, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': process.env.NEXT_PUBLIC_APP_URL || 'https://brainbattle.vercel.app',
        'X-Title': 'BrainBattle',
      },
      body: JSON.stringify({
        model: 'openai/gpt-4o-mini',
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.9,
        max_tokens: 400,
      }),
    })

    if (!res.ok) {
      const err = await res.text()
      console.error('[OpenRouter] Error:', err)
      return NextResponse.json({ error: 'AI generation failed', detail: err }, { status: 502 })
    }

    const data = await res.json()
    const raw = data.choices?.[0]?.message?.content?.trim()

    if (!raw) {
      return NextResponse.json({ error: 'Empty AI response' }, { status: 502 })
    }

    // Strip markdown code fences if present
    const cleaned = raw.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```\s*$/i, '').trim()

    const parsed = JSON.parse(cleaned)

    // Validate shape
    if (
      typeof parsed.text !== 'string' ||
      !Array.isArray(parsed.options) ||
      parsed.options.length !== 4 ||
      typeof parsed.correctIndex !== 'number'
    ) {
      return NextResponse.json({ error: 'Invalid AI response shape', raw }, { status: 502 })
    }

    const question: Question = {
      id: crypto.randomUUID(),
      text: parsed.text,
      options: parsed.options,
      correctIndex: Math.min(3, Math.max(0, parsed.correctIndex)),
      category: parsed.category || category || 'General Knowledge',
      difficulty: parsed.difficulty || difficulty || 'medium',
      timeLimit: parsed.timeLimit || 20,
      hostComment: parsed.hostComment,
    }

    return NextResponse.json({ question })
  } catch (e) {
    console.error('[generate-question] Error:', e)
    return NextResponse.json({ error: String(e) }, { status: 500 })
  }
}
