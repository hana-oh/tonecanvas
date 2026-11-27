/**
 * Character emoji assignment.
 * Assigns distinct emojis to characters for visual identification
 * across Panel A (editor) and Panel B (watercolor columns).
 */

const NARRATOR_EMOJI = '📖';

const CHARACTER_EMOJIS = [
  '⚔️', '👑', '🌹', '🛡️', '🎭', '💫', '🦊', '🌙',
  '🔥', '💎', '🗡️', '🌿', '🎪', '🦅', '🌊', '⭐',
];

/**
 * Get the emoji for a character based on their ID.
 * Prefers extracted emoji from LLM; falls back to pool-based assignment.
 * Narrator always gets 📖.
 */
export function getCharacterEmoji(
  speakerId: string,
  characters: { id: string; name: string; emoji?: string }[],
): string {
  if (speakerId === 'narrator' || !speakerId) return NARRATOR_EMOJI;

  const index = characters.findIndex(c => c.id === speakerId);
  if (index < 0) return '💬';

  const char = characters[index];
  if (char.emoji) return char.emoji;

  return CHARACTER_EMOJIS[index % CHARACTER_EMOJIS.length];
}
