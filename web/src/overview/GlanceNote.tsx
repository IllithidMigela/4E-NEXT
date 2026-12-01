// 速览页「备注」分区：玩家自己手动添加的小胶囊记录（当前条件、临时加值、DM 现场裁定……）。
// 每条备注是一枚 MD3 input chip（自带删除按钮），末尾的「添加手记」是 assist chip；
// 点胶囊弹 MD3 对话框编辑 —— 与人物卡共用一份数据（char.glanceNotes），换页/导出/同步都是同一份。
// 短休/长休不会清空它：休息清的是规则上的临时状态，备注是玩家自己写下的东西。
import { useState, type Dispatch, type SetStateAction } from "react";
import { createPortal } from "react-dom";
import type { Character } from "../sheet/character";
import { AssistChip, ChipSet, FilledButton, InputChip, OutlinedTextField, TextButton } from "../components/md";
import SheetDialog from "../components/SheetDialog";
import { GlanceZone } from "./ui";

interface Props {
  char: Character;
  setChar: Dispatch<SetStateAction<Character>>;
}

export default function GlanceNote({ char, setChar }: Props) {
  const notes = char.glanceNotes ?? [];
  // null = 没在编辑；index -1 = 新建，其余为要编辑的那条
  const [draft, setDraft] = useState<{ index: number; text: string } | null>(null);

  function commit() {
    if (!draft) return;
    const value = draft.text.trim();
    if (value) {
      setChar((p) => {
        const list = p.glanceNotes ?? [];
        const next = draft.index < 0 ? [...list, value] : list.map((n, i) => (i === draft.index ? value : n));
        return { ...p, glanceNotes: next };
      });
    }
    setDraft(null);
  }

  function remove(index: number) {
    setChar((p) => ({ ...p, glanceNotes: (p.glanceNotes ?? []).filter((_, i) => i !== index) }));
  }

  return (
    <GlanceZone label="备注" className="z-note">
      <ChipSet className="gl-note-chips">
        {notes.map((note, i) => (
          <InputChip
            key={i}
            label={note}
            title={note}
            // 组件自带的删除按钮默认按英文「Remove <内容>」播报，这里换成中文（aria-label-remove 原样生效）
            ariaLabelRemove={"删除手记：" + note}
            onRemove={(e) => {
              // md-input-chip 收到 remove 事件后默认会自己 this.remove() 摘掉节点；
              // 这里是 React 受控列表，阻止默认动作、交给 state 删，否则两边各删一个、会多掉一条。
              e.preventDefault();
              remove(i);
            }}
            onClick={() => setDraft({ index: i, text: note })}
          />
        ))}
        <AssistChip className="gl-note-add" title="添加一条手记" onClick={() => setDraft({ index: -1, text: "" })}>
          <span slot="icon" className="material-symbols-outlined">add</span>
          添加手记
        </AssistChip>
      </ChipSet>
      {notes.length === 0 && <p className="hint">还没有手记。点「添加手记」，把当前的条件和加值记成一条胶囊。</p>}

      {draft &&
        createPortal(
          <SheetDialog
            open
            headline={draft.index < 0 ? "添加手记" : "编辑手记"}
            sub="速览页备注"
            extraClass="gl-note-dialog"
            noCloseButton
            onClose={() => setDraft(null)}
            actions={
              <>
                <TextButton onClick={() => setDraft(null)}>取消</TextButton>
                <FilledButton disabled={!draft.text.trim()} onClick={commit}>
                  {draft.index < 0 ? "添加" : "保存"}
                </FilledButton>
              </>
            }
          >
            <OutlinedTextField
              className="gl-note-edit"
              label="内容"
              value={draft.text}
              placeholder="例如：被震慑（至下回合结束）"
              onInput={(e) => {
                const value = (e.target as unknown as { value: string }).value ?? "";
                setDraft((d) => (d ? { ...d, text: value } : d));
              }}
              // 单行输入，回车即提交（与「添加 / 保存」同一个出口）
              onKeyDown={(e) => {
                if (e.key === "Enter" && draft.text.trim()) {
                  e.preventDefault();
                  commit();
                }
              }}
            />
          </SheetDialog>,
          document.body
        )}
    </GlanceZone>
  );
}
