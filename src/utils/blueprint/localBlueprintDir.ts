/**
 * Desktop Web helper for connecting directly to the player's local ONI `blueprints/` directory
 * via the File System Access API (`showDirectoryPicker`).
 *
 * When a `.blueprint` file is written back into the authorized folder, Blueprints Expanded's
 * built-in `FileSystemWatcher` hot-reloads it in-game without restarting Oxygen Not Included.
 */

export interface LocalBlueprintFileEntry {
  /** Relative path using forward slashes (e.g. "大叔/大叔炼钢.blueprint") */
  relPath: string;
  /** Filename without extension */
  name: string;
  /** Subfolder name relative to root ("" for root folder) */
  folder: string;
  size: number;
  lastModified: number;
  handle: FileSystemFileHandle;
}

type FsWindow = Window & {
  showDirectoryPicker?: (opts?: { mode?: 'read' | 'readwrite'; id?: string }) => Promise<FileSystemDirectoryHandle>;
};

export function supportsLocalBlueprintDirAccess(): boolean {
  if (typeof window === 'undefined') return false;
  return typeof (window as FsWindow).showDirectoryPicker === 'function';
}

export async function pickLocalBlueprintDirectory(): Promise<FileSystemDirectoryHandle | null> {
  if (!supportsLocalBlueprintDirAccess()) return null;
  try {
    const picker = (window as FsWindow).showDirectoryPicker!;
    return await picker({ id: 'oni-blueprints-dir', mode: 'readwrite' });
  } catch (err) {
    // User cancelled or browser blocked
    if (err instanceof DOMException && err.name === 'AbortError') return null;
    throw err;
  }
}

export async function scanLocalBlueprintDirectory(
  rootHandle: FileSystemDirectoryHandle,
): Promise<LocalBlueprintFileEntry[]> {
  const out: LocalBlueprintFileEntry[] = [];

  const walk = async (dir: FileSystemDirectoryHandle, folderRel: string) => {
    const iterable = dir as unknown as {
      entries: () => AsyncIterable<[string, FileSystemHandle]>;
    };
    for await (const [entryName, handle] of iterable.entries()) {
      if (entryName.startsWith('._')) continue;
      if (handle.kind === 'directory') {
        const nextFolder = folderRel ? `${folderRel}/${entryName}` : entryName;
        await walk(handle as FileSystemDirectoryHandle, nextFolder);
      } else if (handle.kind === 'file') {
        if (!entryName.endsWith('.blueprint') && !entryName.endsWith('.json')) continue;
        const fileHandle = handle as FileSystemFileHandle;
        const file = await fileHandle.getFile();
        out.push({
          relPath: folderRel ? `${folderRel}/${entryName}` : entryName,
          name: entryName.replace(/\.(blueprint|json)$/i, ''),
          folder: folderRel,
          size: file.size,
          lastModified: file.lastModified,
          handle: fileHandle,
        });
      }
    }
  };

  await walk(rootHandle, '');
  return out.sort((a, b) => b.lastModified - a.lastModified);
}

export async function readLocalBlueprintFile(entry: LocalBlueprintFileEntry): Promise<string> {
  const file = await entry.handle.getFile();
  return file.text();
}

function sanitizeBlueprintFileName(name: string): string {
  const cleaned = name.replace(/[\\/:*?"<>|]/g, '_').trim();
  return cleaned || 'unnamed_blueprint';
}

export async function writeLocalBlueprintFile(
  rootHandle: FileSystemDirectoryHandle,
  params: { folder?: string; name: string; jsonText: string },
): Promise<{ relPath: string }> {
  let targetDir = rootHandle;
  const cleanFolder = (params.folder || '')
    .split(/[\\/]+/)
    .map((s) => s.replace(/[\\/:*?"<>|]/g, '_').trim())
    .filter(Boolean);

  for (const seg of cleanFolder) {
    targetDir = await targetDir.getDirectoryHandle(seg, { create: true });
  }

  const fileName = `${sanitizeBlueprintFileName(params.name)}.blueprint`;
  const fileHandle = await targetDir.getFileHandle(fileName, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(params.jsonText);
  await writable.close();

  const relPath = cleanFolder.length > 0 ? `${cleanFolder.join('/')}/${fileName}` : fileName;
  return { relPath };
}
