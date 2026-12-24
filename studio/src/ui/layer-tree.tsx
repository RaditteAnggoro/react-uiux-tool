import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { Icon } from "./icons";

export interface LayerItem { id: string; icon: string; caption: string; title: string; locked?: boolean; hidden?: boolean }
export interface LayerGroup { id: string; name: string; meta: string; items: LayerItem[] }

/** Sections with their objects. Items arrive with the topmost object first. */
export default function LayerTree({ groups, selected, selectedGroup, expanded, searchLabel, toggleLabel, tools, onExpand, onSelect, onSelectGroup, onMenu }: {
  groups: LayerGroup[];
  selected: string[];
  selectedGroup?: string | null;
  expanded: Set<string>;
  searchLabel: string;
  toggleLabel: string;
  tools: ReactNode;
  onExpand: (groupId: string, open: boolean) => void;
  onSelect: (itemId: string, groupId: string, additive: boolean) => void;
  /** Without it, the name of a section folds and unfolds it. */
  onSelectGroup?: (groupId: string) => void;
  onMenu?: (event: MouseEvent, itemId: string, groupId: string) => void;
}) {
  const [search, setSearch] = useState("");
  const list = useRef<HTMLUListElement>(null);
  const query = search.trim().toLowerCase();
  const only = selected.length === 1 ? selected[0] : null;
  useEffect(() => {
    list.current?.querySelector<HTMLElement>('ul [aria-pressed="true"]')?.scrollIntoView({ block: "nearest" });
  }, [only]);
  return <>
    <div className="ui-tree-tools">
      <input type="search" aria-label={searchLabel} placeholder={searchLabel} value={search} onChange={event => setSearch(event.target.value)} />
      {tools}
    </div>
    <ul className="ui-tree" ref={list}>
      {groups.map(group => {
        const items = group.items.filter(item => !query || `${item.title} ${item.caption}`.toLowerCase().includes(query));
        if (query && !items.length) return null;
        const open = Boolean(query) || expanded.has(group.id);
        const toggle = () => onExpand(group.id, !open);
        return <li key={group.id} data-band={group.id}>
          <div className="ui-tree-row">
            <button type="button" className="ui-tree-toggle" aria-expanded={open} aria-label={`${toggleLabel}: ${group.name}`} onClick={toggle}>
              <span className="ui-caret" aria-hidden="true" />
            </button>
            <button type="button" className="ui-tree-name" aria-pressed={onSelectGroup ? !selected.length && selectedGroup === group.id : undefined}
              onClick={() => onSelectGroup ? onSelectGroup(group.id) : toggle()}>
              <Icon name="section" size={15} /><span>{group.name}</span><small>{group.meta}</small>
            </button>
          </div>
          {open && <ul>{items.map(item => <li key={item.id}><div className="ui-tree-row">
            <button type="button" className="ui-tree-name" aria-pressed={selected.includes(item.id)} title={item.title} data-layer={item.id}
              onContextMenu={onMenu && (event => onMenu(event, item.id, group.id))}
              onClick={event => onSelect(item.id, group.id, event.shiftKey || event.metaKey || event.ctrlKey)}>
              <Icon name={item.icon} size={15} /><span>{item.caption}</span>
            </button>
            {(item.locked || item.hidden) && <span className="ui-tree-flags">
              {item.locked && <Icon name="lock" size={14} />}{item.hidden && <Icon name="eye-off" size={14} />}
            </span>}
          </div></li>)}</ul>}
        </li>;
      })}
    </ul>
  </>;
}
