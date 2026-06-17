import { DynamoDBClient } from "@aws-sdk/client-dynamodb"
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb"

const client = new DynamoDBClient({
  region: process.env.AWS_REGION ?? "us-east-1",
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
  },
})

export const db = DynamoDBDocumentClient.from(client)
export const TABLE = process.env.DYNAMODB_TABLE ?? "LiveQuiz"

// TTL: rooms expire 24 hours after creation
export function ttlInSeconds(hoursFromNow = 24): number {
  return Math.floor(Date.now() / 1000) + hoursFromNow * 3600
}

// Key builders
export const pk = (code: string) => `ROOM#${code}`
export const skMeta = () => "METADATA"
export const skPlayer = (playerId: string) => `PLAYER#${playerId}`
export const skQuestion = (index: number) => `QUESTION#${String(index).padStart(4, "0")}`
export const skAnswer = (index: number, playerId: string) => `ANSWER#${String(index).padStart(4, "0")}#${playerId}`
