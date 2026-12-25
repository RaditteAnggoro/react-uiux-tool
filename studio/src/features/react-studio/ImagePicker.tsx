import { useEffect, useRef, useState } from "react";
import type { ProjectImage } from "../../../../src/engine/types";
import { api } from "../../api";
import type { Key } from "../../i18n";
import { Icon } from "../../ui/icons";
import { PropertyRow } from "../../ui/panel";

export type ChosenPicture = { file: string; alt: string; width?: number };
/** Shown at once. A search finds the others. */
const SHOWN = 60;
/** A photo is wider than most places on a page. */
const FIRST_WIDTH = 320;
const altOf = (file: string) => file.split("/").at(-1)!.replace(/\.[^.]*$/, "").replace(/[-_\s]+/g, " ").trim();
const sizeOf = (bytes: number) => bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

/** The pictures that are already in the project. Nothing is copied or uploaded. */
export default function ImagePicker({ project, withText, tr, onChoose, onClose }: {
  project: string;
  /** Whether the picture is new and needs a description. */
  withText: boolean;
  tr: (key: Key) => string; onChoose: (picture: ChosenPicture) => void; onClose: () => void;
}) {
  const [images, setImages] = useState<ProjectImage[] | null>(null), [truncated, setTruncated] = useState(false);
  const [sources, setSources] = useState<Record<string, string | null>>({});
  const [search, setSearch] = useState(""), [chosen, setChosen] = useState(""), [alt, setAlt] = useState(""), [error, setError] = useState("");
  const asked = useRef(new Set<string>());
  const query = `expectedProject=${encodeURIComponent(project)}`;
  useEffect(() => {
    api<{ images: ProjectImage[]; truncated: boolean }>(`images?${query}`)
      .then((result) => { setImages(result.images); setTruncated(result.truncated); }, (problem: Error) => setError(problem.message));
  }, [query]);
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const found = (images ?? []).filter(({ file }) => words.every((word) => file.toLowerCase().includes(word)));
  const shown = found.slice(0, SHOWN);
  useEffect(() => {
    let stopped = false;
    const waiting = shown.map((image) => image.file).filter((file) => !asked.current.has(file));
    // A few at a time, so that a large project stays responsive.
    const load = async () => {
      for (let file = waiting.shift(); file && !stopped; file = waiting.shift()) {
        const name = file;
        asked.current.add(name);
        const source = await api<{ source: string | null }>(`image?${query}&file=${encodeURIComponent(name)}`).then((result) => result.source, () => null);
        setSources((current) => ({ ...current, [name]: source }));
      }
    };
    for (let worker = 0; worker < 4; worker++) void load();
    return () => { stopped = true; };
  }, [query, shown.map((image) => image.file).join("\n")]);
  const pictures = useRef(new Map<string, HTMLImageElement>());
  const choose = (file: string) => {
    const natural = pictures.current.get(file)?.naturalWidth;
    onChoose({ file, alt: (file === chosen ? alt : altOf(file)).trim(), ...(natural ? { width: Math.min(natural, FIRST_WIDTH) } : {}) });
  };
  return <>
    <input type="search" className="picker-search" aria-label={tr("searchPictures")} placeholder={tr("searchPictures")} value={search} onChange={(event) => setSearch(event.target.value)} />
    {error && <p role="alert">{error}</p>}
    {!images && !error && <p role="status">{tr("picturesLoading")}</p>}
    {images && !found.length && <p>{tr(images.length ? "noPicturesFound" : "noPictures")}</p>}
    <div className="picker-grid" role="group" aria-label={tr("choosePicture")}>
      {shown.map(({ file, size }) => <button key={file} type="button" aria-pressed={file === chosen} title={file}
        onClick={() => { setChosen(file); setAlt(altOf(file)); }} onDoubleClick={() => choose(file)}>
        <span className="picker-thumb">{sources[file]
          ? <img src={sources[file]!} alt="" ref={(node) => { if (node) pictures.current.set(file, node); else pictures.current.delete(file); }} />
          : <Icon name="assets" size={24} />}</span>
        <span>{file.split("/").at(-1)}</span>
        <small>{file.includes("/") ? file.slice(0, file.lastIndexOf("/")) : "."} · {sizeOf(size)}</small>
      </button>)}
    </div>
    {(found.length > shown.length || truncated) && <p>{tr("morePictures")}</p>}
    {withText && chosen && <PropertyRow label={tr("pictureText")}><input value={alt} onChange={(event) => setAlt(event.target.value)} /></PropertyRow>}
    <div className="modal-footer">
      <button type="button" className="button" onClick={onClose}>{tr("cancel")}</button>
      <button type="button" className="button accent" disabled={!chosen} onClick={() => choose(chosen)}>{tr("usePicture")}</button>
    </div>
  </>;
}
