import { submitDocument, docJson, documentError } from "@/lib/document-ai";
export const maxDuration = 60;
export async function POST(request: Request) { try { return docJson(await submitDocument(request),202); } catch (e) { return documentError(e); } }
