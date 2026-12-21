import { z } from "zod";
export const gameTypes = ["LUDO", "UNO", "MONOPOLY", "SNAKES_LADDERS"] as const;
export type GameType = (typeof gameTypes)[number];
export const gameNames: Record<GameType, string> = {
  LUDO: "Ludo",
  UNO: "UNO",
  MONOPOLY: "Monopoly",
  SNAKES_LADDERS: "Snakes & Ladders",
};
export const playerSchema = z.object({
  id: z.string(),
  name: z.string(),
  isBot: z.boolean(),
  ready: z.boolean(),
  connected: z.boolean().optional(),
});
export const roomSchema = z.object({
  id: z.string().uuid(),
  version: z.number().int(),
  hostId: z.string(),
  gameType: z.enum(gameTypes),
  private: z.boolean(),
  maxPlayers: z.number(),
  status: z.enum(["LOBBY", "PLAYING", "ENDED"]),
  matchId: z.string().nullable(),
  players: z.array(playerSchema),
  gameState: z
    .object({
      activePlayerId: z.string(),
      subState: z.string(),
      winnerId: z.string().nullable(),
      gameSpecificState: z.record(z.string(), z.unknown()),
    })
    .passthrough()
    .nullable(),
  scoreboard: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      score: z.number(),
      rank: z.number(),
      winner: z.boolean(),
      isBot: z.boolean(),
    }),
  ),
});
export type GameRoom = z.infer<typeof roomSchema>;
export const commandSchema = z.object({
  roomId: z.string().uuid(),
  version: z.number().int().nonnegative(),
  requestId: z.string().uuid(),
  type: z.enum(["JOIN", "READY", "START", "INVITE", "ACTION"]),
  token: z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .optional(),
  target: z.string().uuid().optional(),
  ready: z.boolean().optional(),
  bots: z.number().int().min(0).max(5).optional(),
  action: z.string().min(1).max(40).optional(),
  payload: z.record(z.string(), z.unknown()).default({}),
});
export const leaderSchema = z.object({
  user_id: z.string().uuid(),
  name: z.string(),
  rank: z.number(),
  wins: z.number(),
  played: z.number(),
  losses: z.number(),
  draws: z.number(),
});
export const historySchema = z.object({
  match_id: z.string().uuid(),
  game_type: z.enum(gameTypes),
  placement: z.number(),
  score: z.number(),
  outcome: z.enum(["win", "loss", "draw"]),
  completed_at: z.string(),
});

export const replySchema = z.object({
  ok: z.boolean(),
  room: z.unknown().optional(),
  token: z.string().optional(),
  rooms: z
    .array(
      z.object({
        id: z.string().uuid(),
        gameType: z.enum(gameTypes),
        players: z.number(),
        maxPlayers: z.number(),
      }),
    )
    .optional(),
  error: z.string().optional(),
});

export type GameReply = z.infer<typeof replySchema>;
