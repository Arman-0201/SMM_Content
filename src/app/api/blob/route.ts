import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { getUser } from "@/lib/auth";
import { FILE_TYPES } from "@/lib/file-types";
import { can } from "@/lib/permissions";

/** Issues short-lived tokens so large videos go straight to Blob storage (Vercel functions cap bodies at 4.5 MB). */
export async function POST(req: Request) {
  try {
    const body = (await req.json()) as HandleUploadBody;
    const json = await handleUpload({
      body, request: req,
      onBeforeGenerateToken: async (pathname) => {
        if (!can(await getUser(), "media.write")) throw new Error("Not allowed");
        const ext = pathname.split(".").pop() ?? "";
        if (!/^uploads\/[\w-]+\.\w+$/.test(pathname) || !Object.hasOwn(FILE_TYPES, ext)) throw new Error("File type is not allowed");
        return { allowedContentTypes: [FILE_TYPES[ext].mime], maximumSizeInBytes: 500 * 1024 * 1024, addRandomSuffix: false };
      },
    });
    return Response.json(json);
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Upload failed" }, { status: 400 });
  }
}
