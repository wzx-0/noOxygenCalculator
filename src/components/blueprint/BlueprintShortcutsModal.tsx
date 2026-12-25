import React, { useEffect } from 'react';
import { Keyboard, X } from 'lucide-react';

interface BlueprintShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUT_GROUPS: Array<{
  title: string;
  items: Array<{ keys: string; desc: string }>;
}> = [
  {
    title: '画布工具与导航',
    items: [
      { keys: 'V / H / X / C / I / M / T', desc: '选择 / 抓手 / 橡皮擦 / 剪刀断管 / 吸管 / 标尺测距 / 文字备注' },
      { keys: '1 ~ 8', desc: '切换 8 个视图图层（总览 / 房间 / 气液 / 5 层管线）' },
      { keys: '0 / + / -', desc: '自适应居中 / 放大 / 缩小视图' },
      { keys: '中键 / 右键拖 / Space+拖', desc: '平滑平移画布；滚轮绕光标缩放' },
      { keys: '/ 或 Ctrl+K', desc: '聚焦左侧组件搜索栏（↑↓ 选择，Enter 确认）' },
    ],
  },
  {
    title: 'CAD 高效铺设与编辑',
    items: [
      { keys: 'Shift + 拖拽（砖/墙/梯）', desc: '矩形实心铺砖；按住 Shift+Alt 铺设空心外框围墙' },
      { keys: '拖拽管线时按 Tab', desc: '即时切换 L 型折线拐角方向（水平优先 ↔ 垂直优先）' },
      { keys: 'Shift + 拖拽（橡皮擦）', desc: '按当前视图隔离规则框选批量擦除' },
      { keys: 'R / F', desc: '旋转 90° / 水平翻转（含粘贴区与多选原地镜像）' },
      { keys: '↑ ↓ ← →', desc: '对选中建筑执行单格微调（自动碰撞校验）' },
    ],
  },
  {
    title: '选区、复制与安全操作',
    items: [
      { keys: '左键空白处拖拽（选择模式）', desc: '框选多个建筑与管线区域' },
      { keys: 'Alt + 拖拽（选中建筑）', desc: '原地克隆拖拽副本' },
      { keys: 'Ctrl+C / Ctrl+V / Ctrl+D', desc: '复制选区（可选含管线液气）/ 光标跟随粘贴 / 快速复用' },
      { keys: 'Ctrl+A / Ctrl+Z / Ctrl+Y', desc: '全选当前层建筑 / 撤销 / 重做' },
      { keys: '右键 / Esc', desc: '右键或 Esc 取消当前工具与选中，Esc 关闭弹窗（删除选中请按 Delete 或 Backspace）' },
    ],
  },
];

export const BlueprintShortcutsModal: React.FC<BlueprintShortcutsModalProps> = ({
  open,
  onClose,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === '?') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-xl border border-oni-border bg-oni-surface shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-oni-border bg-oni-bg/60">
          <div className="flex items-center gap-2 text-sm font-bold text-oni-text-strong">
            <Keyboard className="w-4 h-4 text-oni-oxygen" />
            <span>蓝图设计器快捷键与效率操作</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md text-oni-text-muted hover:text-oni-text-strong hover:bg-oni-surface-hover"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 max-h-[75vh] overflow-y-auto space-y-4">
          {SHORTCUT_GROUPS.map((group) => (
            <div key={group.title} className="space-y-1.5">
              <div className="text-xs font-semibold text-oni-oxygen">{group.title}</div>
              <div className="divide-y divide-oni-border/60 rounded-lg border border-oni-border overflow-hidden">
                {group.items.map((item) => (
                  <div
                    key={item.keys}
                    className="flex items-center justify-between gap-4 px-3 py-2 bg-oni-bg/40 text-xs"
                  >
                    <kbd className="font-mono text-[11px] px-1.5 py-0.5 rounded border border-oni-border bg-oni-surface text-oni-text-strong shrink-0">
                      {item.keys}
                    </kbd>
                    <span className="text-oni-text-body text-right">{item.desc}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
