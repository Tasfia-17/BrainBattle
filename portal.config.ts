import { defineConfig, allow, block } from '@portalsdk/config'

/**
 * BrainBattle — Portal channel configuration
 *
 * Channels:
 *   game-{id}-questions    broadcast: server → all players (questions, answer counts)
 *   game-{id}-leaderboard  broadcast: server → all players (scores, reveal, game-over)
 *   game-{id}-reactions    standard:  players → players (emoji reactions)
 *
 * Security model:
 * - All channels allow anonymous access (players don't sign in)
 * - questions + leaderboard channels are broadcast mode so the server
 *   publishes once and Portal fans out — not all players need publish rights
 * - reactions channel allows player publish for emoji sends
 * - The game server publishes via REST API (sk_) and bypasses client authz
 */
export default defineConfig({
  channels: {
    // Question broadcast — server publishes via REST, clients subscribe only
    'game-*-questions': {
      mode: 'broadcast',
      anonymous: true,
    },

    // Leaderboard broadcast — server publishes via REST, clients subscribe only
    'game-*-leaderboard': {
      mode: 'broadcast',
      anonymous: true,
    },

    // Reactions — players send emoji to each other
    'game-*-reactions': {
      mode: 'standard',
      anonymous: true,
      authz: (ctx) => {
        // Allow all anonymous users to publish reactions (emoji sends)
        return allow({ publish: true, sendDirect: false })
      },
    },
  },
})
