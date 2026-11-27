// The whole backend: a stateless relay over Vercel Blob. All logic lives in the kit.
import { createSyncHandler } from "@afterlife/kit/server";

const handler = createSyncHandler();
export const GET = handler;
export const POST = handler;
