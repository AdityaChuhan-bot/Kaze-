import React, { useState } from 'react';
import {
  ClipboardCopy,
  Download,
  FileCode,
  FileImage,
  FileText,
  Film,
  Paperclip,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { FileShelfItem } from '../../types/wallpaper';

interface MagneticDropTrayProps {
  onDropWallpaper: (files: FileList | File[]) => void;
  onDropShelf: (files: FileList | File[]) => void;
}

export function MagneticDropTray({ onDropWallpaper, onDropShelf }: MagneticDropTrayProps) {
  const [hoveredZone, setHoveredZone] = useState<'wallpaper' | 'shelf' | null>(null);

  const handleDrop = (zone: 'wallpaper' | 'shelf', e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setHoveredZone(null);
    if (e.dataTransfer.files?.length) {
      if (zone === 'wallpaper') onDropWallpaper(e.dataTransfer.files);
      else onDropShelf(e.dataTransfer.files);
    }
  };

  return (
    <div
      key="magnetic-drop"
      className="island-enter grid w-[min(392px,calc(100vw-24px))] grid-cols-2 gap-2 p-2.5"
    >
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setHoveredZone('wallpaper');
        }}
        onDragLeave={() => setHoveredZone((z) => (z === 'wallpaper' ? null : z))}
        onDrop={(e) => handleDrop('wallpaper', e)}
        className={`flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed px-3 py-4 text-center transition-colors ${
          hoveredZone === 'wallpaper'
            ? 'border-sky-400 bg-sky-500/20 text-white'
            : 'border-white/20 bg-white/[0.04] text-zinc-200'
        }`}
      >
        <Upload className="h-4.5 w-4.5 text-sky-400" />
        <div className="text-[12px] font-semibold leading-tight">ASCII Wallpaper</div>
        <div className="text-[10px] text-zinc-400">MP4, WebM, MOV, Image</div>
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setHoveredZone('shelf');
        }}
        onDragLeave={() => setHoveredZone((z) => (z === 'shelf' ? null : z))}
        onDrop={(e) => handleDrop('shelf', e)}
        className={`flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed px-3 py-4 text-center transition-colors ${
          hoveredZone === 'shelf'
            ? 'border-violet-400 bg-violet-500/20 text-white'
            : 'border-white/20 bg-white/[0.04] text-zinc-200'
        }`}
      >
        <Paperclip className="h-4.5 w-4.5 text-violet-300" />
        <div className="text-[12px] font-semibold leading-tight">Pin to File Shelf</div>
        <div className="text-[10px] text-zinc-400">Stage up to 4 files</div>
      </div>
    </div>
  );
}

interface FileShelfPanelProps {
  items: FileShelfItem[];
  onPinFiles: (files: FileList | File[]) => void;
  onPinSnippet: (text: string) => void;
  onRemoveItem: (id: string) => void;
  onCopySnippet: (text: string) => void;
  onPlayAsWallpaper: (item: FileShelfItem) => void;
}

const fmtBytes = (b: number) =>
  b < 1024 ? `${b} B` : b < 1024 * 1024 ? `${Math.round(b / 1024)} KB` : `${(b / (1024 * 1024)).toFixed(1)} MB`;

function itemIcon(item: FileShelfItem) {
  const cls = 'h-3.5 w-3.5 shrink-0';
  if (item.kind === 'text') return <FileText className={`${cls} text-violet-300`} />;
  if (item.mimeType.startsWith('video/')) return <Film className={`${cls} text-sky-300`} />;
  if (item.mimeType.startsWith('image/')) return <FileImage className={`${cls} text-pink-300`} />;
  return <FileCode className={`${cls} text-zinc-300`} />;
}

export function FileShelfPanel({
  items,
  onPinFiles,
  onPinSnippet,
  onRemoveItem,
  onCopySnippet,
  onPlayAsWallpaper,
}: FileShelfPanelProps) {
  const [snippetDraft, setSnippetDraft] = useState('');
  const [showSnippetInput, setShowSnippetInput] = useState(false);

  const handlePasteClipboard = async () => {
    try {
      const txt = await navigator.clipboard.readText();
      if (txt.trim()) {
        onPinSnippet(txt);
        return;
      }
    } catch {
      // Clipboard API restricted; open inline input
    }
    setShowSnippetInput((v) => !v);
  };

  return (
    <div className="space-y-2 rounded-2xl bg-white/[0.04] p-2.5 border border-white/[0.07]">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium text-zinc-300">
          File Shelf · {items.length}/4
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handlePasteClipboard}
            className="flex items-center gap-1 rounded-full bg-white/[0.08] px-2 py-0.5 text-[10.5px] text-zinc-200 hover:bg-white/[0.15] cursor-pointer"
          >
            <Plus className="h-3 w-3" />
            <span>Snippet</span>
          </button>
          <label className="flex items-center gap-1 rounded-full bg-white/[0.08] px-2 py-0.5 text-[10.5px] text-zinc-200 hover:bg-white/[0.15] cursor-pointer">
            <Paperclip className="h-3 w-3" />
            <span>Pin</span>
            <input
              type="file"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) {
                  onPinFiles(e.target.files);
                  e.target.value = '';
                }
              }}
            />
          </label>
        </div>
      </div>

      {showSnippetInput && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (snippetDraft.trim()) {
              onPinSnippet(snippetDraft);
              setSnippetDraft('');
              setShowSnippetInput(false);
            }
          }}
          className="flex items-center gap-1.5"
        >
          <input
            type="text"
            value={snippetDraft}
            onChange={(e) => setSnippetDraft(e.target.value)}
            placeholder="Paste note or link to pin…"
            className="flex-1 rounded-lg bg-white/[0.07] px-2.5 py-1 text-[11.5px] text-white placeholder:text-zinc-500 focus:outline-none focus:ring-1 focus:ring-white/30"
          />
          <button
            type="submit"
            className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-950 cursor-pointer"
          >
            Pin
          </button>
        </form>
      )}

      {items.length === 0 ? (
        <div className="py-1.5 text-[11px] text-zinc-500">
          Drop any file onto the island shelf or pin a text snippet.
        </div>
      ) : (
        <div className="space-y-1">
          {items.map((item) => {
            const canPlay =
              item.kind === 'file' &&
              (item.mimeType.startsWith('video/') || item.mimeType.startsWith('image/'));
            return (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 rounded-xl bg-white/[0.05] px-2.5 py-1.5"
              >
                <div className="flex min-w-0 items-center gap-2">
                  {itemIcon(item)}
                  <div className="min-w-0">
                    <div className="truncate text-[11.5px] font-medium text-zinc-100">
                      {item.name}
                    </div>
                    <div className="text-[10px] text-zinc-500">
                      {item.kind === 'text' ? 'Text Snippet' : item.mimeType.split('/')[1]?.toUpperCase() || 'FILE'}
                      {' · '}
                      {fmtBytes(item.sizeBytes)}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {canPlay && (
                    <button
                      type="button"
                      onClick={() => onPlayAsWallpaper(item)}
                      className="rounded-full bg-sky-500/20 px-2 py-0.5 text-[10px] font-medium text-sky-300 hover:bg-sky-500/30 cursor-pointer"
                    >
                      ASCII
                    </button>
                  )}
                  {item.kind === 'text' && item.textContent ? (
                    <button
                      type="button"
                      onClick={() => onCopySnippet(item.textContent!)}
                      className="flex h-6 w-6 items-center justify-center rounded-full text-zinc-300 hover:bg-white/12 cursor-pointer"
                      aria-label="Copy snippet"
                    >
                      <ClipboardCopy className="h-3 w-3" />
                    </button>
                  ) : item.url ? (
                    <a
                      href={item.url}
                      download={item.name}
                      className="flex h-6 w-6 items-center justify-center rounded-full text-zinc-300 hover:bg-white/12"
                      aria-label={`Download ${item.name}`}
                    >
                      <Download className="h-3 w-3" />
                    </a>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => onRemoveItem(item.id)}
                    className="flex h-6 w-6 items-center justify-center rounded-full text-zinc-500 hover:text-rose-400 cursor-pointer"
                    aria-label={`Remove ${item.name}`}
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
