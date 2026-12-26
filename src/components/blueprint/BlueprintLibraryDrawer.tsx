import React, { useMemo, useState } from 'react';
import {
  CopyPlus,
  Download,
  Folder,
  FolderOpen,
  Gamepad2,
  Pencil,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { BlueprintBuildingDef, BlueprintDocument } from '../../types/blueprint';
import {
  importFromBlueprintsV2,
  parseBlueprintsV2Payload,
} from '../../utils/blueprint/blueprintsV2Codec';
import {
  type LocalBlueprintFileEntry,
  readLocalBlueprintFile,
  supportsLocalBlueprintDirAccess,
} from '../../utils/blueprint/localBlueprintDir';

interface BlueprintLibraryDrawerProps {
  open: boolean;
  onClose: () => void;
  blueprints: BlueprintDocument[];
  activeBlueprintId: string;
  defMap: Record<string, BlueprintBuildingDef>;
  onSelectBlueprint: (id: string) => void;
  onUpdateBlueprint: (doc: BlueprintDocument) => void;
  onAddBlueprint: (doc: BlueprintDocument) => void;
  onDeleteBlueprint: (id: string) => void;
  localDirHandle: FileSystemDirectoryHandle | null;
  localFiles: LocalBlueprintFileEntry[];
  onConnectLocalDir: () => Promise<void>;
  onRefreshLocalDir: () => Promise<void>;
  onToast?: (msg: string) => void;
}

export const BlueprintLibraryDrawer: React.FC<BlueprintLibraryDrawerProps> = ({
  open,
  onClose,
  blueprints,
  activeBlueprintId,
  defMap,
  onSelectBlueprint,
  onUpdateBlueprint,
  onAddBlueprint,
  onDeleteBlueprint,
  localDirHandle,
  localFiles,
  onConnectLocalDir,
  onRefreshLocalDir,
  onToast,
}) => {
  const [tab, setTab] = useState<'web' | 'local'>('web');
  const [query, setQuery] = useState('');
  const [folderFilter, setFolderFilter] = useState<string>('__all__');
  const [sortBy, setSortBy] = useState<'updated' | 'name'>('updated');
  const [preserveMod, setPreserveMod] = useState(false); // Default SKIP per user preference
  const [busyPath, setBusyPath] = useState<string | null>(null);
  const [editingFolderId, setEditingFolderId] = useState<string | null>(null);
  const [folderDraft, setFolderDraft] = useState('');
  const [editingNameId, setEditingNameId] = useState<string | null>(null);
  const [nameDraft, setNameDraft] = useState('');

  const canUseFs = supportsLocalBlueprintDirAccess();

  const webFolders = useMemo(() => {
    const counts = new Map<string, number>();
    for (const bp of blueprints) {
      const f = (bp.folder || '').trim();
      counts.set(f, (counts.get(f) ?? 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => a[0].localeCompare(b[0], 'zh-CN'));
  }, [blueprints]);

  const localFolders = useMemo(() => {
    const counts = new Map<string, number>();
    for (const f of localFiles) {
      counts.set(f.folder, (counts.get(f.folder) ?? 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => a[0].localeCompare(b[0], 'zh-CN'));
  }, [localFiles]);

  const filteredWeb = useMemo(() => {
    const q = query.trim().toLowerCase();
    return blueprints
      .filter((bp) => {
        if (folderFilter !== '__all__' && (bp.folder || '').trim() !== folderFilter) return false;
        if (!q) return true;
        return (
          bp.name.toLowerCase().includes(q) ||
          (bp.description || '').toLowerCase().includes(q) ||
          (bp.folder || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) =>
        sortBy === 'updated'
          ? (b.updatedAt || 0) - (a.updatedAt || 0)
          : a.name.localeCompare(b.name, 'zh-CN'),
      );
  }, [blueprints, folderFilter, query, sortBy]);

  const filteredLocal = useMemo(() => {
    const q = query.trim().toLowerCase();
    return localFiles
      .filter((f) => {
        if (folderFilter !== '__all__' && f.folder !== folderFilter) return false;
        if (!q) return true;
        return f.name.toLowerCase().includes(q) || f.folder.toLowerCase().includes(q);
      })
      .sort((a, b) =>
        sortBy === 'updated'
          ? b.lastModified - a.lastModified
          : a.name.localeCompare(b.name, 'zh-CN'),
      );
  }, [localFiles, folderFilter, query, sortBy]);

  if (!open) return null;

  const handleImportLocalFile = async (entry: LocalBlueprintFileEntry) => {
    setBusyPath(entry.relPath);
    try {
      const text = await readLocalBlueprintFile(entry);
      const parsed = await parseBlueprintsV2Payload(text);
      const { doc, report } = importFromBlueprintsV2(parsed, defMap, {
        preserveModBuildings: preserveMod,
        folder: entry.folder || undefined,
        fallbackName: entry.name,
      });
      onAddBlueprint(doc);
      onSelectBlueprint(doc.id);
      const skippedCount = report.skippedModBuildings.reduce((s, x) => s + x.count, 0);
      onToast?.(
        skippedCount > 0
          ? `已导入「${doc.name}」（建筑 ${report.matchedBuildings}，管线 ${report.matchedConduits}，跳过 ${skippedCount} 个 Mod 建筑）`
          : `已导入「${doc.name}」（建筑 ${report.matchedBuildings}，管线 ${report.matchedConduits}）`,
      );
      onClose();
    } catch (e) {
      onToast?.(`导入失败：${e instanceof Error ? e.message : '格式错误'}`);
    } finally {
      setBusyPath(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-start bg-black/55 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md h-full bg-oni-surface border-r border-oni-border shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-oni-border">
          <div className="flex items-center gap-2">
            <FolderOpen className="w-4 h-4 text-oni-oxygen" />
            <h2 className="text-sm font-bold text-oni-text-strong">蓝图库管理器</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭蓝图库"
            className="p-1 rounded text-oni-text-muted hover:text-oni-text-strong hover:bg-oni-surface-hover"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Source tabs */}
        <div className="flex items-center gap-1 p-2 border-b border-oni-border bg-oni-bg/50">
          <button
            type="button"
            onClick={() => {
              setTab('web');
              setFolderFilter('__all__');
            }}
            className={`flex-1 px-2.5 py-1.5 rounded-md text-xs transition-colors ${
              tab === 'web'
                ? 'bg-oni-surface text-oni-text-strong font-semibold border border-oni-border'
                : 'text-oni-text-muted hover:text-oni-text-strong'
            }`}
          >
            Web 本地蓝图 ({blueprints.length})
          </button>
          {canUseFs && (
            <button
              type="button"
              onClick={() => {
                setTab('local');
                setFolderFilter('__all__');
              }}
              className={`flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-md text-xs transition-colors ${
                tab === 'local'
                  ? 'bg-oni-surface text-oni-oxygen font-semibold border border-oni-oxygen/50'
                  : 'text-oni-text-muted hover:text-oni-text-strong'
              }`}
            >
              <Gamepad2 className="w-3.5 h-3.5" />
              <span>游戏目录 {localDirHandle ? `(${localFiles.length})` : ''}</span>
            </button>
          )}
        </div>

        {/* Search + Sort + Folder chips */}
        <div className="p-3 space-y-2 border-b border-oni-border">
          <div className="flex items-center gap-1.5">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-oni-text-subtle" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="搜索蓝图名称 / 文件夹 / 描述…"
                className="w-full pl-8 pr-2.5 py-1.5 rounded-md border border-oni-border bg-oni-bg text-xs text-oni-text placeholder:text-oni-text-subtle"
              />
            </div>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'updated' | 'name')}
              className="px-2 py-1.5 rounded-md border border-oni-border bg-oni-bg text-xs text-oni-text-body"
            >
              <option value="updated">按时间</option>
              <option value="name">按名称</option>
            </select>
          </div>

          <div className="flex flex-wrap gap-1">
            <button
              type="button"
              onClick={() => setFolderFilter('__all__')}
              className={`px-2 py-0.5 rounded text-[11px] border ${
                folderFilter === '__all__'
                  ? 'border-oni-oxygen/60 bg-oni-oxygen/12 text-oni-oxygen font-semibold'
                  : 'border-oni-border bg-oni-bg text-oni-text-muted hover:text-oni-text-strong'
              }`}
            >
              全部
            </button>
            {(tab === 'web' ? webFolders : localFolders).map(([fname, count]) => (
              <button
                key={fname || '__root__'}
                type="button"
                onClick={() => setFolderFilter(fname)}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] border ${
                  folderFilter === fname
                    ? 'border-oni-oxygen/60 bg-oni-oxygen/12 text-oni-oxygen font-semibold'
                    : 'border-oni-border bg-oni-bg text-oni-text-muted hover:text-oni-text-strong'
                }`}
              >
                <Folder className="w-3 h-3" />
                <span>{fname || '主文件夹'}</span>
                <span className="font-mono text-[10px] opacity-75">{count}</span>
              </button>
            ))}
          </div>

          {tab === 'local' && localDirHandle && (
            <label className="flex items-center gap-2 text-[11px] text-oni-text-muted cursor-pointer">
              <input
                type="checkbox"
                checked={preserveMod}
                onChange={(e) => setPreserveMod(e.target.checked)}
              />
              <span>保留未知 Mod 建筑为占位块（默认跳过）</span>
            </label>
          )}
        </div>

        {/* List body */}
        <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
          {tab === 'web' ? (
            filteredWeb.length === 0 ? (
              <div className="py-10 text-center text-xs text-oni-text-subtle">暂无匹配蓝图</div>
            ) : (
              filteredWeb.map((bp) => {
                const active = bp.id === activeBlueprintId;
                const isEditingFolder = editingFolderId === bp.id;
                const isEditingName = editingNameId === bp.id;
                return (
                  <div
                    key={bp.id}
                    className={`rounded-lg border p-2.5 transition-colors ${
                      active
                        ? 'border-oni-oxygen bg-oni-oxygen/8'
                        : 'border-oni-border bg-oni-bg/40 hover:bg-oni-surface-hover'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectBlueprint(bp.id);
                          onClose();
                        }}
                        className="flex-1 min-w-0 text-left"
                      >
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-semibold text-oni-text-strong truncate">
                            {bp.name}
                          </span>
                          {bp.folder && (
                            <span className="px-1.5 py-0 rounded bg-oni-surface border border-oni-border text-[10px] text-oni-text-subtle truncate max-w-[90px]">
                              {bp.folder}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] font-mono tabular-nums text-oni-text-subtle mt-0.5">
                          {bp.width}×{bp.height} · 建筑 {bp.buildings.length}
                          {bp.notes?.length ? ` · 备注 ${bp.notes.length}` : ''}
                        </div>
                        {bp.description && (
                          <div className="text-[11px] text-oni-text-muted truncate mt-0.5">
                            {bp.description}
                          </div>
                        )}
                      </button>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          title="重命名蓝图"
                          onClick={() => {
                            setEditingFolderId(null);
                            setEditingNameId(isEditingName ? null : bp.id);
                            setNameDraft(bp.name);
                          }}
                          className="p-1 rounded text-oni-text-subtle hover:text-oni-oxygen hover:bg-oni-surface"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          title="设置文件夹分类"
                          onClick={() => {
                            setEditingNameId(null);
                            setEditingFolderId(isEditingFolder ? null : bp.id);
                            setFolderDraft(bp.folder || '');
                          }}
                          className="p-1 rounded text-oni-text-subtle hover:text-oni-oxygen hover:bg-oni-surface"
                        >
                          <Folder className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          title="复制一份"
                          onClick={() =>
                            onAddBlueprint({
                              ...bp,
                              id: `bp-dup-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                              name: `${bp.name} (副本)`,
                              updatedAt: Date.now(),
                            })
                          }
                          className="p-1 rounded text-oni-text-subtle hover:text-oni-oxygen hover:bg-oni-surface"
                        >
                          <CopyPlus className="w-3.5 h-3.5" />
                        </button>
                        {blueprints.length > 1 && (
                          <button
                            type="button"
                            title="删除蓝图"
                            onClick={() => onDeleteBlueprint(bp.id)}
                            className="p-1 rounded text-oni-text-subtle hover:text-oni-heat hover:bg-oni-surface"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {isEditingName && (
                      <div className="mt-2 pt-2 border-t border-oni-border/70 flex items-center gap-1.5">
                        <input
                          type="text"
                          autoFocus
                          value={nameDraft}
                          onChange={(e) => setNameDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              const nextName = nameDraft.trim();
                              if (nextName) {
                                onUpdateBlueprint({
                                  ...bp,
                                  name: nextName,
                                  updatedAt: Date.now(),
                                });
                              }
                              setEditingNameId(null);
                            } else if (e.key === 'Escape') {
                              setEditingNameId(null);
                            }
                          }}
                          placeholder="输入新蓝图名称"
                          className="flex-1 px-2 py-1 rounded border border-oni-border bg-oni-surface text-[11px] text-oni-text"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const nextName = nameDraft.trim();
                            if (nextName) {
                              onUpdateBlueprint({
                                ...bp,
                                name: nextName,
                                updatedAt: Date.now(),
                              });
                            }
                            setEditingNameId(null);
                          }}
                          className="px-2 py-1 rounded bg-oni-oxygen text-oni-on-accent text-[11px] font-semibold"
                        >
                          保存
                        </button>
                      </div>
                    )}

                    {isEditingFolder && (
                      <div className="mt-2 pt-2 border-t border-oni-border/70 flex items-center gap-1.5">
                        <input
                          type="text"
                          value={folderDraft}
                          onChange={(e) => setFolderDraft(e.target.value)}
                          placeholder="输入文件夹名（留空移至主目录）"
                          className="flex-1 px-2 py-1 rounded border border-oni-border bg-oni-surface text-[11px] text-oni-text"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateBlueprint({
                              ...bp,
                              folder: folderDraft.trim() || undefined,
                              updatedAt: Date.now(),
                            });
                            setEditingFolderId(null);
                          }}
                          className="px-2 py-1 rounded bg-oni-oxygen text-oni-on-accent text-[11px] font-semibold"
                        >
                          保存
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )
          ) : !localDirHandle ? (
            <div className="py-8 px-4 text-center space-y-3">
              <div className="text-xs text-oni-text-body leading-relaxed">
                授权一次本机《缺氧》的 <code>blueprints/</code> 目录后，即可在这里直接浏览全部子目录蓝图，点击导入编辑，并一键写回目录触发游戏内 <b>Blueprints Expanded</b> 热重载。
              </div>
              <div className="text-[11px] font-mono text-oni-text-subtle break-all">
                通常位于：Documents\Klei\OxygenNotIncluded\blueprints
              </div>
              <button
                type="button"
                onClick={() => void onConnectLocalDir()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-oni-oxygen text-oni-on-accent text-xs font-semibold hover:bg-oni-oxygen-hover"
              >
                <FolderOpen className="w-4 h-4" />
                <span>选择游戏 blueprints/ 目录</span>
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between px-1 pb-1">
                <span className="text-[11px] text-oni-bio truncate">
                  已关联：{localDirHandle.name}（{localFiles.length} 份）
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => void onRefreshLocalDir()}
                    title="重新扫描目录"
                    className="p-1 rounded text-oni-text-muted hover:text-oni-oxygen"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void onConnectLocalDir()}
                    className="px-2 py-0.5 rounded border border-oni-border text-[10px] text-oni-text-muted hover:text-oni-oxygen"
                  >
                    更换目录
                  </button>
                </div>
              </div>
              {filteredLocal.length === 0 ? (
                <div className="py-8 text-center text-xs text-oni-text-subtle">目录下暂无匹配蓝图</div>
              ) : (
                filteredLocal.map((entry) => (
                  <div
                    key={entry.relPath}
                    className="rounded-lg border border-oni-border bg-oni-bg/40 p-2.5 flex items-center justify-between gap-2 hover:bg-oni-surface-hover"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-semibold text-oni-text-strong truncate">
                          {entry.name}
                        </span>
                        {entry.folder && (
                          <span className="px-1.5 rounded bg-oni-surface border border-oni-border text-[10px] text-oni-text-subtle truncate max-w-[90px]">
                            {entry.folder}
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] font-mono text-oni-text-subtle mt-0.5">
                        {(entry.size / 1024).toFixed(1)} KB ·{' '}
                        {new Date(entry.lastModified).toLocaleDateString('zh-CN')}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busyPath === entry.relPath}
                      onClick={() => void handleImportLocalFile(entry)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-oni-oxygen/60 bg-oni-oxygen/12 text-oni-oxygen text-[11px] font-semibold hover:bg-oni-oxygen/20 disabled:opacity-50 shrink-0"
                    >
                      <Download className="w-3 h-3" />
                      <span>{busyPath === entry.relPath ? '读取中' : '导入'}</span>
                    </button>
                  </div>
                ))
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
