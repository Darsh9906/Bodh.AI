import { pollDocument, docJson, documentError } from "@/lib/document-ai";
export const maxDuration = 60;
export async function GET(request: Request) { try { return docJson(await pollDocument(request)); } catch (e) { return documentError(e); } }
