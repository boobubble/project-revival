import { useEffect, useRef, useState } from "react";
import {
  ATTACHMENT_MAX_COUNT,
  validateAttachment,
  type UploadedAttachment,
} from "@/lib/chat/attachments";

export type DraftImage = {
  id: string;
  file: File;
  preview: string;
  state: "queued" | "uploading" | "ready" | "failed";
  error: string | null;
  attachment: UploadedAttachment | null;
};
type UploadResult = { ok: true; data: UploadedAttachment } | { ok: false; error: string };
type Options = {
  scope: string;
  upload: (file: File) => Promise<UploadResult>;
  discard: (path: string) => Promise<unknown>;
};

// Browser-only draft bytes and previews never become persisted attachments without acknowledgment.
export function useAttachmentQueue({ scope, upload, discard }: Options) {
  const [images, setImages] = useState<DraftImage[]>([]);
  const [error, setError] = useState<string | null>(null);
  const store = useRef<DraftImage[]>([]);
  const callbacks = useRef({ scope, upload, discard });
  callbacks.current = { scope, upload, discard };
  const generation = useRef(0);
  const pumping = useRef<number | null>(null);
  const publish = () => setImages([...store.current]);
  const release = (image: DraftImage, cleanup: boolean) => {
    URL.revokeObjectURL(image.preview);
    if (cleanup && image.attachment)
      void callbacks.current.discard(image.attachment.path).catch(() => undefined);
  };
  useEffect(() => {
    const lifecycle = generation;
    const releaseDraft = (image: DraftImage) => {
      URL.revokeObjectURL(image.preview);
      if (image.attachment)
        void callbacks.current.discard(image.attachment.path).catch(() => undefined);
    };
    lifecycle.current++;
    for (const image of store.current) releaseDraft(image);
    store.current = [];
    setImages([]);
    setError(null);
    return () => {
      lifecycle.current++;
      for (const image of store.current) releaseDraft(image);
      store.current = [];
    };
    // Scope contains auth revision, verified identity, and selected target.
  }, [scope]);

  async function pump() {
    const ticket = generation.current;
    const actor = callbacks.current.scope;
    if (pumping.current === ticket) return;
    pumping.current = ticket;
    const current = () => generation.current === ticket && callbacks.current.scope === actor;
    try {
      while (current()) {
        const image = store.current.find((item) => item.state === "queued");
        if (!image) break;
        image.state = "uploading";
        publish();
        let result: UploadResult;
        try {
          result = await callbacks.current.upload(image.file);
        } catch {
          result = { ok: false, error: "File upload failed. Please retry." };
        }
        if (!current() || !store.current.some((item) => item.id === image.id)) {
          if (result.ok) void callbacks.current.discard(result.data.path).catch(() => undefined);
          if (!current()) return;
          continue;
        }
        image.state = result.ok ? "ready" : "failed";
        image.attachment = result.ok ? result.data : null;
        image.error = result.ok ? null : result.error;
        publish();
      }
    } finally {
      if (pumping.current === ticket) pumping.current = null;
    }
  }
  function add(files: File[]) {
    setError(null);
    if (files.length + store.current.length > ATTACHMENT_MAX_COUNT) {
      setError("Attach up to four files per message.");
      return;
    }
    const invalid = files.map((file) => validateAttachment(file.type, file.size)).find(Boolean);
    if (invalid) {
      setError(invalid);
      return;
    }
    store.current = [
      ...store.current,
      ...files.map((file): DraftImage => ({
        id: crypto.randomUUID(),
        file,
        preview: URL.createObjectURL(file),
        state: "queued",
        error: null,
        attachment: null,
      })),
    ];
    publish();
    void pump();
  }
  function remove(id: string) {
    const image = store.current.find((item) => item.id === id);
    if (!image) return;
    release(image, true);
    store.current = store.current.filter((item) => item.id !== id);
    publish();
  }
  function retry(id: string) {
    const image = store.current.find((item) => item.id === id);
    if (!image || image.state !== "failed") return;
    image.state = "queued";
    image.error = null;
    publish();
    void pump();
  }
  function take(): UploadedAttachment[] | null {
    if (store.current.some((image) => image.state !== "ready" || !image.attachment)) return null;
    const attachments = store.current.flatMap((image) =>
      image.attachment ? [image.attachment] : [],
    );
    for (const image of store.current) release(image, false);
    store.current = [];
    publish();
    return attachments;
  }
  function retryAll() {
    for (const image of store.current) {
      if (image.state === "failed") {
        image.state = "queued";
        image.error = null;
      }
    }
    setError(null);
    publish();
    void pump();
  }
  function clear() {
    generation.current++;
    for (const image of store.current) release(image, true);
    store.current = [];
    setError(null);
    publish();
  }
  return {
    images,
    error,
    add,
    remove,
    retry,
    retryAll,
    clear,
    dismissError: () => setError(null),
    take,
    pending: images.some((image) => image.state === "queued" || image.state === "uploading"),
    blocked: images.some((image) => image.state !== "ready"),
  };
}
