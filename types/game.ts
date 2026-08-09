// =============================================
// BrainBattle — Shared Game Types
// =============================================

export type GamePhase =
  | 'lobby'       // waiting for players
  | 'starting'    // countdown 3-2-1
  | 'question'    // question displayed, timer running
  | 'reveal'      // correct answer shown, scores updating
  | 'leaderboard' // full leaderboard shown between rounds
  | 'finished'    // game over, final rankings

export interface Player {
  id: string
  name: string
  score: number
  streak: number          // consecutive correct answers
  eliminated: boolean
  answeredAt?: number     // timestamp — used for tie-breaking
  lastAnswer?: string
  lastCorrect?: boolean
  rank?: number
}

export interface Question {
  id: string
  text: string
  options: string[]       // exactly 4 options
  correctIndex: number    // 0-3
  category: string
  difficulty: 'easy' | 'medium' | 'hard'
  timeLimit: number       // seconds
  hostComment?: string    // AI-generated witty comment
}

// All message types that flow through game-{id}-questions channel
export type QuestionMessage =
  | {
      type: 'starting'
      countdown: number
    }
  | {
      type: 'question'
      question: Question
      questionNumber: number
      totalQuestions: number
      endsAt: number      // epoch ms when timer expires
    }
  | {
      type: 'answer-count'
      count: number
      total: number
    }

// What flows through game-{id}-answers channel (player → server via WS only)
export interface AnswerMessage {
  type: 'answer'
  playerId: string
  playerName: string
  questionId: string
  answerIndex: number
  answeredAt: number
}

// All message types that flow through game-{id}-leaderboard channel
export type LeaderboardMessage =
  | {
      type: 'leaderboard'
      players: Player[]
    }
  | {
      type: 'reveal'
      players: Player[]
      correctIndex: number
      fastestPlayer?: string
      commentary?: string
      questionId?: string
    }
  | {
      type: 'game-over'
      players: Player[]
      commentary?: string
    }

// What flows through game-{id}-reactions channel
export interface ReactionMessage {
  type: 'reaction'
  playerId: string
  playerName: string
  emoji: string
}

// What flows through game-{id}-presence channel (Portal handles this natively)
export interface PresenceMetadata {
  name: string
  score: number
  eliminated: boolean
}

// Game room state (in-memory on game engine server)
export interface GameRoom {
  id: string
  hostId: string
  phase: GamePhase
  players: Map<string, Player>
  currentQuestion: Question | null
  questionNumber: number
  totalQuestions: number
  answers: Map<string, AnswerMessage>  // questionId+playerId -> answer
  settings: GameSettings
  createdAt: number
}

export interface GameSettings {
  maxPlayers: number
  totalQuestions: number
  eliminateAfterWrong: boolean
  categories: string[]
  difficulty: 'easy' | 'medium' | 'hard' | 'mixed'
}

export const DEFAULT_SETTINGS: GameSettings = {
  maxPlayers: 20,
  totalQuestions: 10,
  eliminateAfterWrong: false,
  categories: ['General Knowledge', 'Science', 'History', 'Pop Culture', 'Technology'],
  difficulty: 'mixed',
}
