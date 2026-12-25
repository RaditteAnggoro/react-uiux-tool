import { createIdRemap, RenderedIds, sourceVersion } from "../studio/src/source-ids.js";
import { outlineUrl, wrapChoice, wrapStyles, type StyleValue } from "../studio/src/features/react-studio/wrap-styles.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  mkdtemp,
  mkdir,
  writeFile,
  readFile,
  rm,
  symlink,
  chmod,
  stat,
} from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import {
  analyzeProject,
  createPatch,
  createMultiDuplicatePatch,
  createMultiStylePatch,
  applyPatch,
  undoPatch,
  readProjectFile,
  hashSource,
  listProjectImages,
  readProjectImage,
  SourceDraft,
} from "../src/engine/index.js";
import { createCssTokenPatch } from "../src/engine/patches.js";
import type { PatchRequest, JsxElement } from "../src/engine/types.js";
async function fixture(source: string, extra: Record<string, string> = {}) {
  const root = await mkdtemp(path.join(os.tmpdir(), "uiux-engine-"));
  await mkdir(path.join(root, "src"));
  await writeFile(
    path.join(root, "package.json"),
    JSON.stringify({
      name: "fixture",
      dependencies: { react: "19.0.0", vite: "7.0.0" },
      scripts: { dev: "vite" },
    }),
  );
  await writeFile(path.join(root, "src/App.tsx"), source);
  for (const [file, text] of Object.entries(extra)) {
    await mkdir(path.dirname(path.join(root, file)), { recursive: true });
    await writeFile(path.join(root, file), text);
  }
  return { root, cleanup: () => rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }) };
}
function req(
  el: JsxElement,
  operation: PatchRequest["operation"],
  value?: string | number | boolean,
  name?: string,
): PatchRequest {
  return {
    file: el.source.file,
    elementId: el.id,
    expectedHash: el.hash,
    operation,
    value,
    name,
    scope: "instance",
  };
}
const SIMPLE = `import React, { useState } from 'react';\r\n// Keep my comment exactly.\r\nexport default function App() {\r\n  const [count, setCount] = useState(0);\r\n  const submit = () => setCount(count + 1);\r\n  return <main><button className="primary" onClick={submit}>Search</button><p>Result</p></main>;\r\n}\r\n`;
test("a reviewed root token preserves comments, BOM and CRLF and cannot bypass stale or duplicate CSS", async () => {
  const file = "src/theme.css";
  const original = "\uFEFF/* --accent: red; keep this comment */\r\n:root { --accent: /* base */ #aabbcc  ; }\r\n";
  const nextValue = "var(--main-color, #112233)";
  const expected = original.replace("#aabbcc", nextValue);
  const { root, cleanup } = await fixture(SIMPLE, { [file]: original });
  try {
    const patch = await createCssTokenPatch(root, file, "--accent", hashSource(original), nextValue);
    assert.equal(patch.after, expected);
    assert.equal(await readFile(path.join(root, file), "utf8"), original);
    assert.match(patch.diff, /var\(--main-color, #112233\)/);
    const repeated = path.join(root, "src/other.css");
    await writeFile(repeated, '@media (prefers-color-scheme: dark) { :root { --accent: red; } }');
    await assert.rejects(applyPatch(root, patch, true), /exactly one/);
    await rm(repeated);
    await writeFile(path.join(root, file), original + "/* external */\r\n");
    await assert.rejects(applyPatch(root, patch, true), /Source conflict/);
    await writeFile(path.join(root, file), original);
    for (const bad of ["url(https://example.test)", "red; --other: blue", "var(--accent"]) {
      await assert.rejects(createCssTokenPatch(root, file, "--accent", hashSource(original), bad), /supported value/);
    }
    const checkpoint = await applyPatch(root, patch, true);
    assert.equal(await readFile(path.join(root, file), "utf8"), expected);
    await undoPatch(root, checkpoint);
    assert.equal(await readFile(path.join(root, file), "utf8"), original);
  } finally {
    await cleanup();
  }
});

test("source draft combines edits without writes, supports history and rejects external conflicts", async () => {
  const f = await fixture(SIMPLE);
  try {
    const file = path.join(f.root, "src/App.tsx");
    const draft = new SourceDraft(f.root);
    let analysis = await draft.analysis();
    let button = analysis.elements.find((element) => element.tag === "button")!;
    analysis = (await draft.edit(req(button, "text", "First"))).analysis;
    button = analysis.elements.find((element) => element.tag === "button")!;
    analysis = (await draft.edit(req(button, "style", "12px", "marginLeft"))).analysis;
    assert.equal(await readFile(file, "utf8"), SIMPLE);
    assert.equal(draft.count, 2);
    await draft.undo();
    assert.equal(draft.canRedo, true);
    await draft.redo();
    const conflict = SIMPLE.replace(">Search<", ">External<");
    await writeFile(file, conflict);
    await assert.rejects(draft.commit(true), /conflict/i);
    assert.equal(draft.count, 2);
    assert.equal(await readFile(file, "utf8"), conflict);
    const external = "// external before\r\n" + SIMPLE;
    await writeFile(file, external);
    const [checkpoint] = await draft.commit(true);
    const saved = await readFile(file, "utf8");
    assert.match(saved, /First/);
    assert.match(saved, /marginLeft/);
    assert.match(saved, /onClick=\{submit\}/);
    assert.ok(saved.startsWith("// external before\r\n"));
    await undoPatch(f.root, checkpoint!);
    assert.equal(await readFile(file, "utf8"), external);
  } finally { await f.cleanup(); }
});
test("multi-file draft checks all files before saving and preserves cross-file history", async () => {
  const f = await fixture(SIMPLE, { "src/Other.tsx": "function Other(){return <section>Other</section>}\n" });
  try {
    const appPath = path.join(f.root, "src/App.tsx");
    const otherPath = path.join(f.root, "src/Other.tsx");
    const originalOther = await readFile(otherPath, "utf8");
    const draft = new SourceDraft(f.root);
    let analysis = await draft.analysis();
    analysis = (await draft.edit(req(analysis.elements.find((element) => element.tag === "button")!, "text", "Changed"))).analysis;
    await draft.edit(req(analysis.elements.find((element) => element.tag === "section")!, "text", "Updated"));
    assert.equal(await readFile(appPath, "utf8"), SIMPLE);
    await draft.undo();
    await draft.redo();
    await writeFile(otherPath, originalOther.replace(">Other<", ">External<"));
    await assert.rejects(draft.commit(true), /conflict/i);
    assert.equal(await readFile(appPath, "utf8"), SIMPLE);
    await writeFile(otherPath, originalOther + " // external");
    assert.equal((await draft.commit(true)).length, 2);
    assert.match(await readFile(appPath, "utf8"), /Changed/);
    assert.match(await readFile(otherPath, "utf8"), /Updated/);
    assert.match(await readFile(otherPath, "utf8"), /\/\/ external/);
  } finally { await f.cleanup(); }
});
test("a failed second write restores the earlier file without overwriting a newer editor's bytes", async () => {
  const other = "function Other(){return <section>Other</section>}\r\n";
  const f = await fixture(SIMPLE, { "src/Other.tsx": other });
  try {
    const appPath = path.join(f.root, "src/App.tsx");
    const otherPath = path.join(f.root, "src/Other.tsx");
    const external = other.replace(">Other<", ">External<");
    let reachedFirstWrite = false;
    let failSecond = true;
    const draft = new SourceDraft(f.root, async (root, patch, approved) => {
      if (patch.file === "src/Other.tsx" && failSecond) {
        assert.match(await readFile(appPath, "utf8"), /First draft/);
        reachedFirstWrite = true;
        await writeFile(otherPath, external);
      }
      return applyPatch(root, patch, approved);
    });
    let report = await draft.analysis();
    report = (await draft.edit(req(report.elements.find(e => e.tag === "button")!, "text", "First draft"))).analysis;
    await draft.edit(req(report.elements.find(e => e.tag === "section")!, "text", "Second draft"));
    await assert.rejects(draft.commit(true), /^Error: Source conflict: external edits detected; no file was changed\.$/);
    assert.ok(reachedFirstWrite);
    assert.equal(await readFile(appPath, "utf8"), SIMPLE);
    assert.equal(await readFile(otherPath, "utf8"), external);
    assert.equal(draft.count, 2);
    await writeFile(otherPath, other);
    failSecond = false;
    assert.equal((await draft.commit(true)).length, 2);
  } finally { await f.cleanup(); }
});

test("analyzer is read-only and detects concrete evidence, handlers, aliases and dynamic editability", async () => {
  const f = await fixture(
    SIMPLE.replace(
      "<p>Result</p>",
      "<p>Result</p>{[1,2].map(n => <span>{n}</span>)}",
    ),
    {
      "tsconfig.json": '{"compilerOptions":{"paths":{"@/*":["src/*"]}}}',
      "src/theme.css": ":root { --brand-color: #635BFF; }",
      "src/node_modules/skip.tsx":
        "const Skip = () => <div>Never scanned</div>;",
    },
  );
  try {
    const before = await readFile(path.join(f.root, "src/App.tsx"));
    const r = await analyzeProject(f.root);
    assert.equal(r.detected.framework, "vite-react");
    assert.deepEqual(r.detected.aliases, { "@/*": ["src/*"] });
    assert.ok(
      r.components
        .find((c) => c.name === "App")
        ?.behavior.includes("local-state"),
    );
    assert.equal(
      r.elements.find((e) => e.tag === "button")?.events[0]?.expression,
      "submit",
    );
    assert.equal(
      r.elements.find((e) => e.tag === "span")?.editability,
      "READ_ONLY",
    );
    assert.equal(r.styleTokens[0]?.name, "--brand-color");
    assert.ok(!r.files.some((f) => f.file.includes("node_modules")));
    assert.deepEqual(await readFile(path.join(f.root, "src/App.tsx")), before);
  } finally {
    await f.cleanup();
  }
});
test("literal edit stages without writes, apply preserves CRLF/comments/hooks/handlers, undo restores exact bytes", async () => {
  const f = await fixture(SIMPLE);
  try {
    const r = await analyzeProject(f.root);
    const button = r.elements.find((e) => e.tag === "button")!;
    const p = await createPatch(f.root, req(button, "text", "Find"));
    assert.equal(
      await readFile(path.join(f.root, "src/App.tsx"), "utf8"),
      SIMPLE,
    );
    assert.equal(p.after, SIMPLE.replace(">Search<", ">Find<"));
    assert.match(p.diff, /-.*Search/);
    await assert.rejects(applyPatch(f.root, p, false), /approval/);
    const checkpoint = await applyPatch(f.root, p, true);
    assert.equal(
      await readFile(path.join(f.root, "src/App.tsx"), "utf8"),
      p.after,
    );
    await undoPatch(f.root, checkpoint);
    assert.equal(
      await readFile(path.join(f.root, "src/App.tsx"), "utf8"),
      SIMPLE,
    );
  } finally {
    await f.cleanup();
  }
});
test("apply and undo reject external edits and never overwrite them", async () => {
  const f = await fixture(SIMPLE);
  try {
    const r = await analyzeProject(f.root);
    const p = await createPatch(
      f.root,
      req(
        r.elements.find((e) => e.tag === "button")!,
        "prop",
        "new",
        "className",
      ),
    );
    await writeFile(
      path.join(f.root, "src/App.tsx"),
      SIMPLE + "// external\r\n",
    );
    await assert.rejects(applyPatch(f.root, p, true), /conflict/);
    assert.equal(
      await readFile(path.join(f.root, "src/App.tsx"), "utf8"),
      SIMPLE + "// external\r\n",
    );
    await writeFile(path.join(f.root, "src/App.tsx"), SIMPLE);
    const checkpoint = await applyPatch(f.root, p, true);
    await writeFile(path.join(f.root, "src/App.tsx"), p.after + "// newer");
    await assert.rejects(undoPatch(f.root, checkpoint), /conflict/);
    assert.equal(
      await readFile(path.join(f.root, "src/App.tsx"), "utf8"),
      p.after + "// newer",
    );
  } finally {
    await f.cleanup();
  }
});
test("reject traversal, secrets and symlink escapes at source boundary", async () => {
  const f = await fixture(SIMPLE);
  const outside = await mkdtemp(path.join(os.tmpdir(), "uiux-outside-"));
  try {
    await writeFile(
      path.join(outside, "secret.tsx"),
      'const token = "private"',
    );
    const windows = process.platform === "win32";
    const escapedFile = windows ? "src/linked/secret.tsx" : "src/escape.tsx";
    await symlink(
      windows ? outside : path.join(outside, "secret.tsx"),
      path.join(f.root, windows ? "src/linked" : escapedFile),
      windows ? "junction" : "file",
    );
    await writeFile(path.join(f.root, ".env"), "SECRET=true");
    await assert.rejects(readProjectFile(f.root, "../secret.tsx"), /Invalid/);
    await assert.rejects(
      readProjectFile(f.root, path.join(outside, "secret.tsx")),
      /Invalid/,
    );
    await assert.rejects(readProjectFile(f.root, escapedFile), /Symlink/);
    await assert.rejects(readProjectFile(f.root, ".env"), /Unsupported|Secret/);
    const report = await analyzeProject(f.root);
    assert.ok(!report.files.some((f) => f.file === escapedFile));
  } finally {
    await f.cleanup();
    await rm(outside, { recursive: true, force: true });
  }
});
test("analysis rejects the canonical home directory as an overbroad project root", async () => {
  await assert.rejects(
    analyzeProject(os.homedir()),
    /specific project directory/,
  );
});
test("type-safe custom literal prop edits resolve exact file and preserve shared implementation", async () => {
  const source = `import { Button } from './Button';\nexport default function App(){ return <main><Button variant="outline" onClick={submit}>Find</Button></main>; }`;
  const shared = `type Props = {variant: 'outline' | 'solid'; onClick: () => void; children: string};\nexport function Button(props: Props) { return <button>{props.children}</button>; }`;
  const f = await fixture(source, { "src/Button.tsx": shared });
  try {
    const r = await analyzeProject(f.root);
    const button = r.elements.find((e) => e.tag === "Button")!;
    assert.deepEqual(button.props.find((p) => p.name === "variant")?.options, [
      "outline",
      "solid",
    ]);
    await assert.rejects(
      createPatch(f.root, req(button, "prop", "other", "variant")),
      /Allowed values/,
    );
    const patch = await createPatch(
      f.root,
      req(button, "prop", "solid", "variant"),
    );
    assert.equal(
      patch.after,
      source.replace('variant="outline"', 'variant="solid"'),
    );
    assert.equal(
      await readFile(path.join(f.root, "src/Button.tsx"), "utf8"),
      shared,
    );
    await assert.rejects(
      createPatch(f.root, {
        ...req(button, "prop", "solid", "variant"),
        scope: "shared",
        confirmScope: true,
      }),
      /inside an exported shared component implementation/,
    );
    const native = r.elements.find((e) => e.tag === "button")!;
    await assert.rejects(
      createPatch(f.root, req(native, "prop", "x", "className")),
      /shared/,
    );
    await assert.rejects(
      createPatch(f.root, {
        ...req(native, "prop", "x", "className"),
        scope: "shared",
      }),
      /confirmation/,
    );
    const sharedPatch = await createPatch(f.root, {
      ...req(native, "prop", "x", "className"),
      scope: "shared",
      confirmScope: true,
    });
    assert.equal(sharedPatch.file, "src/Button.tsx");
    assert.equal(sharedPatch.impact.knownUsages, 1);
    assert.deepEqual(sharedPatch.impact.files, ["src/Button.tsx"]);
    assert.deepEqual(sharedPatch.impact.usageFiles, ["src/App.tsx"]);
  } finally {
    await f.cleanup();
  }
});
test("declared untyped JavaScript props accept an explicitly selected primitive", async () => {
  const source = "import Button from './Button'; export default function App(){return <main><Button /></main>}";
  const f = await fixture(source, { "src/Button.jsx": "export default function Button({ label }) { return <button>{label}</button> }" });
  try {
    const report = await analyzeProject(f.root);
    const button = report.elements.find((element) => element.tag === "Button")!;
    const definition = report.components.find((component) => component.id === button.componentId)!;
    assert.equal(definition.props.find((prop) => prop.name === "label")?.type, "unknown");
    const patch = await createPatch(f.root, req(button, "prop", "Search", "label"));
    assert.match(patch.after, /<Button label="Search"\s*\/>/);
    await assert.rejects(createPatch(f.root, req(button, "prop", "x", "invented")), /known component contract/);
    assert.equal(await readFile(path.join(f.root, "src/App.tsx"), "utf8"), source);
    await applyPatch(f.root, patch, true);
    const updated = (await analyzeProject(f.root)).elements.find((element) => element.tag === "Button")!;
    const second = await createPatch(f.root, req(updated, "prop", "Find", "label"));
    assert.match(second.after, /label="Find"/);
  } finally {
    await f.cleanup();
  }
});
test("exported component implementations require shared scope even with zero indexed usages", async () => {
  const f = await fixture(
    "export default function App(){return <main>Route</main>}",
    {
      "src/Exported.tsx":
        'export function Exported(){return <button className="base">Shared</button>}',
    },
  );
  try {
    const r = await analyzeProject(f.root);
    const button = r.elements.find(
      (e) => e.source.file === "src/Exported.tsx" && e.tag === "button",
    )!;
    assert.equal(button.references.knownCount, 0);
    await assert.rejects(
      createPatch(f.root, req(button, "prop", "changed", "className")),
      /exported Exported implementation/,
    );
    const patch = await createPatch(f.root, {
      ...req(button, "prop", "changed", "className"),
      scope: "shared",
      confirmScope: true,
    });
    assert.equal(patch.impact.knownUsages, 0);
    assert.deepEqual(patch.impact.usageFiles, []);
  } finally {
    await f.cleanup();
  }
});
test("literal React.lazy usage links the imported default screen without weakening shared scope", async () => {
  const f = await fixture('import {lazy as load} from "react"; const Menu=load(()=>import("./Screen")); export default function App(){return <main><Menu /></main>}', {
    "src/Screen.tsx": 'export default function Screen(){return <section><button>Run</button></section>}',
  });
  try {
    const report = await analyzeProject(f.root);
    const usage = report.elements.find((element) => element.tag === "Menu")!;
    const screen = report.components.find((component) => component.name === "Screen")!;
    assert.equal(usage.componentId, screen.id);
    assert.equal(screen.references.length, 1);
    const button = report.elements.find((element) => element.source.file === "src/Screen.tsx" && element.tag === "button")!;
    assert.equal(button.references.knownCount, 1);
    await assert.rejects(createPatch(f.root, req(button, "text", "Changed")), /shared|exported/i);
    const patch = await createPatch(f.root, { ...req(button, "text", "Changed"), scope: "shared", confirmScope: true });
    assert.match(patch.after, />Changed<\/button>/);
  } finally {
    await f.cleanup();
  }
});
test("computed and non-React lazy factories are not treated as static screen imports", async () => {
  const f = await fixture('function lazy(x:any){return x} const menu = "./Screen"; const Menu=lazy(()=>import(menu)); export default function App(){return <main><Menu /></main>}', {
    "src/Screen.tsx": 'export default function Screen(){return <button>Run</button>}',
  });
  try {
    const report = await analyzeProject(f.root);
    const screen = report.components.find((component) => component.name === "Screen")!;
    assert.equal(screen.references.length, 0);
    assert.ok(!report.files.find((file) => file.file === "src/App.tsx")!.imports.some((item) => item.kind === "lazy-default"));
  } finally {
    await f.cleanup();
  }
});
test("blocks map/conditional/spread, expression and event editing", async () => {
  const f = await fixture(
    `export default function App(){return <main>{[1].map(n=><button title="row">Row</button>)}{ok && <p>Conditional</p>}<input {...props} /><button title={name} onClick={submit}>Static</button></main>}`,
  );
  try {
    const r = await analyzeProject(f.root);
    for (const el of r.elements.filter((e) => e.dynamic && !e.conditional))
      await assert.rejects(
        createPatch(f.root, req(el, "prop", "bad", "title")),
        /expression|Repeated|Conditional|Spread/i,
      );
    const staticButton = r.elements.find(
      (e) => e.tag === "button" && !e.dynamic,
    )!;
    await assert.rejects(
      createPatch(f.root, req(staticButton, "prop", "bad", "title")),
      /Expression/,
    );
    await assert.rejects(
      createPatch(f.root, req(staticButton, "prop", "bad", "onClick")),
      /code-owned/,
    );
    await assert.rejects(
      createPatch(f.root, {
        ...req(staticButton, "text", "x"),
        elementId: "src/App.tsx:99999",
      }),
      /Unknown/,
    );
  } finally {
    await f.cleanup();
  }
});
test("conditional JSX: literal text and props are editable, everything else stays in code", async () => {
  const source = `const Tag=({label,tone}:{label:string;tone?:"a"|"b"})=><b className={tone}>{label}</b>;
export default function App(){const node = busy ? <i title="wait">Wait</i> : null;return <main>
{open && <p title="t1" className={cls} style={{color:"red"}}>Open</p>}
{tab === 1 ? <h2>One</h2> : (<><h3>Two</h3><Tag label="Three" tone="a" /></>)}
{open && <p>Total {count}</p>}
{open && <input value="x" {...rest} />}
{open && rows.map(row => <em title="row">Row</em>)}
{rows.map(row => row.on && <u title="on">On</u>)}
{open && render(() => <s title="cb">Callback</s>)}
{open && [<q title="list">List</q>]}
<Card icon={open && <small title="slot">Slot</small>} /></main>}`;
  const f = await fixture(source);
  try {
    const r = await analyzeProject(f.root);
    const at = (tag: string, text?: string) => r.elements.find((e) => e.tag === tag && (text === undefined || e.text === text))!;
    for (const [el, from, to] of [[at("p", "Open"), ">Open<", ">New<"], [at("h2"), ">One<", ">New<"], [at("h3"), ">Two<", ">New<"], [at("i"), ">Wait<", ">New<"]] as const) {
      assert.equal(el.editability, "EDITABLE", el.tag);
      assert.equal((await createPatch(f.root, req(el, "text", "New"))).after, source.replace(from, to));
    }
    assert.equal((await createPatch(f.root, req(at("p", "Open"), "prop", "t2", "title"))).after, source.replace('"t1"', '"t2"'));
    const usage = r.elements.find((e) => e.tag === "Tag")!;
    assert.equal((await createPatch(f.root, req(usage, "prop", "b", "tone"))).after, source.replace('tone="a"', 'tone="b"'));
    await assert.rejects(createPatch(f.root, req(at("p", "Open"), "prop", "x", "className")), /Expression/);
    for (const operation of ["remove", "duplicate", "move", "insert", "style", "event"] as const)
      await assert.rejects(createPatch(f.root, { ...req(at("p", "Open"), operation, "blue", "color"), direction: "up" }), /condition in code|structurally/, operation);
    // Text next to an expression, spreads, rows, callbacks, lists and slots stay read-only.
    for (const el of [r.elements.find((e) => e.tag === "p" && e.text === null)!, at("input"), at("em"), at("u"), at("s"), at("q"), at("small")]) {
      assert.equal(el.editability, "READ_ONLY", el.tag);
      await assert.rejects(createPatch(f.root, req(el, "prop", "x", "title")), el.tag);
      await assert.rejects(createPatch(f.root, req(el, "text", "x")), el.tag);
    }
  } finally {
    await f.cleanup();
  }
});
test("static reorder, insertion, removal, text escaping and nesting constraints", async () => {
  const f = await fixture(
    "export default function App(){return <main><p>First</p><p>Second</p><aside>Remove me</aside><button onClick={submit}>Keep event</button><ul><li>Item</li></ul></main>}",
  );
  try {
    let r = await analyzeProject(f.root);
    const p = r.elements.find((e) => e.text === "Second")!;
    const moved = await createPatch(f.root, {
      ...req(p, "move"),
      direction: "up",
    });
    assert.match(moved.after, /<p>Second<\/p><p>First<\/p>/);
    const main = r.elements.find((e) => e.tag === "main")!;
    const insert = await createPatch(f.root, {
      ...req(main, "insert", "<New {text}>", "p"),
      position: "inside",
    });
    assert.match(insert.after, /&lt;New &#123;text&#125;&gt;/);
    const removed = await createPatch(
      f.root,
      req(r.elements.find((e) => e.tag === "aside")!, "remove"),
    );
    assert.doesNotMatch(removed.after, /Remove me/);
    const removedButton = await createPatch(f.root, req(r.elements.find((e) => e.tag === "button")!, "remove"));
    assert.doesNotMatch(removedButton.after, /Keep event/);
    const ul = r.elements.find((e) => e.tag === "ul")!;
    await assert.rejects(
      createPatch(f.root, req(ul, "insert", "wrong", "div")),
      /Lists/,
    );
    await assert.rejects(
      createPatch(f.root, req(main, "insert", "bad", "script")),
      /registered/,
    );
  } finally {
    await f.cleanup();
  }
});
test("removing a static button with an event retains the handler and other controls", async () => {
  const source = 'export default function App(){const handle=()=>{};return <main>{condition && <p>Keep dynamic</p>}<button onClick={handle}>Existing</button><button onClick={handle}>New button</button></main>}';
  const f = await fixture(source);
  try {
    const report = await analyzeProject(f.root);
    const button = report.elements.find((element) => element.tag === "button" && element.text === "New button")!;
    const patch = await createPatch(f.root, req(button, "remove"));
    assert.equal(patch.after, source.replace('<button onClick={handle}>New button</button>', ''));
    const checkpoint = await applyPatch(f.root, patch, true);
    await undoPatch(f.root, checkpoint);
    assert.equal(await readFile(path.join(f.root, "src/App.tsx"), "utf8"), source);
  } finally {
    await f.cleanup();
  }
});
test("multiline insertion keeps child indentation and CRLF while single-line insertion stays minimal", async () => {
  const source = 'export default function App(){\r\n  return (\r\n    <main>\r\n      <span>Keep</span>\r\n    </main>\r\n  );\r\n}\r\n';
  const f = await fixture(source);
  try {
    const report = await analyzeProject(f.root);
    const main = report.elements.find((element) => element.tag === "main")!;
    const patch = await createPatch(f.root, { ...req(main, "insert", "New", "p"), position: "inside" });
    assert.equal(patch.after, source.replace('    </main>', '      <p>New</p>\r\n    </main>'));
    assert.equal(await readFile(path.join(f.root, "src/App.tsx"), "utf8"), source);
  } finally {
    await f.cleanup();
  }
});
test("empty text elements accept their first literal without allowing container rewrites", async () => {
  const source = 'export default function App(){return <main><p></p><div></div><span>{value}</span></main>}';
  const f = await fixture(source);
  try {
    const report = await analyzeProject(f.root);
    const paragraph = report.elements.find((element) => element.tag === "p")!;
    assert.ok(paragraph.operations.includes("text"));
    const patch = await createPatch(f.root, req(paragraph, "text", "Hello & welcome"));
    assert.equal(patch.after, source.replace('<p></p>', '<p>Hello &amp; welcome</p>'));
    const div = report.elements.find((element) => element.tag === "div")!;
    await assert.rejects(createPatch(f.root, req(div, "text", "unsafe")), /static text child/);
    const span = report.elements.find((element) => element.tag === "span")!;
    await assert.rejects(createPatch(f.root, req(span, "text", "unsafe")), /static text child|read.only/i);
  } finally {
    await f.cleanup();
  }
});
test("event bindings can be added, changed and removed without rewriting handler logic", async () => {
  const source = "export default function App(){const first=()=>{};const second=()=>{};return <main><button>Save</button><button onClick={() => first()}>Custom</button></main>}";
  const f = await fixture(source);
  try {
    const button = async () => (await analyzeProject(f.root)).elements.find((element) => element.tag === "button" && element.text === "Save")!;
    const add = await createPatch(f.root, req(await button(), "event", "first", "onClick"));
    await applyPatch(f.root, add, true);
    assert.match(await readFile(path.join(f.root, "src/App.tsx"), "utf8"), /onClick=\{first\}/);
    const change = await createPatch(f.root, req(await button(), "event", "second", "onClick"));
    await applyPatch(f.root, change, true);
    assert.match(await readFile(path.join(f.root, "src/App.tsx"), "utf8"), /onClick=\{second\}/);
    const removal = await createPatch(f.root, req(await button(), "remove-event", undefined, "onClick"));
    const checkpoint = await applyPatch(f.root, removal, true);
    const after = await readFile(path.join(f.root, "src/App.tsx"), "utf8");
    assert.doesNotMatch(after, /onClick=\{second\}/);
    assert.match(after, /const second=\(\)=>\{\}/);
    await undoPatch(f.root, checkpoint);
    assert.match(await readFile(path.join(f.root, "src/App.tsx"), "utf8"), /onClick=\{second\}/);
    const custom = (await analyzeProject(f.root)).elements.find((element) => element.tag === "button" && element.text === "Custom")!;
    await assert.rejects(createPatch(f.root, req(custom, "remove-event", undefined, "onClick")), /source-owned|read.only/i);
    await assert.rejects(createPatch(f.root, req(custom, "event", "first", "onClick")), /source-owned|read.only/i);
    await assert.rejects(createPatch(f.root, req(await button(), "event", "missing", "onClick")), /not an existing callable/);
  } finally { await f.cleanup(); }
});

test("configured insertion validates specific values and existing event functions", async () => {
  const source =
    "import {useCallback} from 'react';export default function App(){const handleSave=useCallback(()=>{},[]);return <main></main>}";
  const f = await fixture(source);
  try {
    const report = await analyzeProject(f.root);
    const main = report.elements.find((element) => element.tag === "main")!;
    const patch = await createPatch(f.root, {
      ...req(main, "insert", "Save draft", "button"),
      position: "inside",
      insertProps: [
        { name: "title", value: "Save safely" },
        { name: "tabIndex", value: 2 },
      ],
      insertEvent: { name: "onClick", handler: "handleSave" },
    });
    assert.match(
      patch.after,
      /<button title="Save safely" tabIndex=\{2\} onClick=\{handleSave\}>Save draft<\/button>/,
    );
    assert.equal(
      await readFile(path.join(f.root, "src/App.tsx"), "utf8"),
      source,
    );
    await assert.rejects(
      createPatch(f.root, {
        ...req(main, "insert", "Unsafe", "button"),
        insertEvent: { name: "onClick", handler: "missingHandler" },
      }),
      /not an existing callable/,
    );
    await assert.rejects(
      createPatch(f.root, {
        ...req(main, "insert", "Unsafe", "button"),
        insertProps: [{ name: "dangerouslySetInnerHTML", value: "x" }],
      }),
      /Unsupported inserted property/,
    );
  } finally {
    await f.cleanup();
  }
});
test("project components with proven required props are rejected before writing", async () => {
  const f = await fixture('export default function App(){return <main></main>}', {
    'src/Badge.tsx': 'export default function Badge({caption}:{caption:string}){return <span>{caption.toUpperCase()}</span>}',
  });
  try {
    const report = await analyzeProject(f.root);
    const main = report.elements.find((element) => element.tag === "main")!;
    const badge = report.components.find((component) => component.name === "Badge")!;
    const request = { ...req(main, "insert"), insertComponent: { name: badge.name, sourceFile: badge.source.file, defaultExported: true } };
    await assert.rejects(createPatch(f.root, request), /not supported.*required caption/i);
    assert.equal(await readFile(path.join(f.root, "src/App.tsx"), "utf8"), 'export default function App(){return <main></main>}');
    const patch = await createPatch(f.root, { ...request, insertProps: [{ name: "caption", value: "Ready" }] });
    assert.match(patch.after, /<Badge caption="Ready" \/>/);
  } finally { await f.cleanup(); }
});
test("project components cannot be inserted inside an HTML button", async () => {
  const source = 'export default function App(){return <main><button>Existing</button><p>Text</p></main>}';
  const f = await fixture(source, { 'src/Control.tsx': 'export default function Control(){return <button>Control</button>}' });
  try {
    const report = await analyzeProject(f.root);
    const button = report.elements.find((element) => element.tag === "button")!;
    const control = report.components.find((component) => component.name === "Control")!;
    await assert.rejects(createPatch(f.root, { ...req(button, "insert"), insertComponent: { name: control.name, sourceFile: control.source.file, defaultExported: true } }), /cannot be nested in a button/);
    const paragraph = report.elements.find((element) => element.tag === "p")!;
    await assert.rejects(createPatch(f.root, { ...req(paragraph, "insert"), insertComponent: { name: control.name, sourceFile: control.source.file, defaultExported: true } }), /cannot safely accept/);
    assert.equal(await readFile(path.join(f.root, "src/App.tsx"), "utf8"), source);
  } finally { await f.cleanup(); }
});
test("form insertions use existing project wrappers and refuse a tab container", async () => {
  const source = 'import Button from "./Button";export default function App(){return <main><Form><Form.Field label="Name"><input /></Form.Field><Form.Button><Button label="Save" /></Form.Button></Form><TabPane>{renderTabBody()}</TabPane></main>}';
  const f = await fixture(source, { 'src/Button.tsx': 'export default function Button({label}:{label?:string}){return <button>{label}</button>}' });
  try {
    const report = await analyzeProject(f.root);
    const form = report.elements.find((element) => element.tag === "Form")!;
    const button = report.components.find((component) => component.name === "Button")!;
    const request = { ...req(form, "insert"), insertComponent: { name: button.name, sourceFile: button.source.file, defaultExported: true }, insertProps: [{ name: "label", value: "New button" }] };
    const patch = await createPatch(f.root, request);
    assert.match(patch.after, /<Form\.Button><Button label="New button" \/><\/Form\.Button><\/Form>/);
    const input = await createPatch(f.root, req(form, "insert", "", "input"));
    assert.match(input.after, /<Form\.Field label="New field"><input \/><\/Form\.Field><\/Form>/);
    const tab = report.elements.find((element) => element.tag === "TabPane")!;
    await assert.rejects(createPatch(f.root, { ...request, elementId: tab.id }), /select the form inside the tab/i);
    assert.equal(await readFile(path.join(f.root, "src/App.tsx"), "utf8"), source);
  } finally { await f.cleanup(); }
});
test("compound wrappers are inferred from actual component usage and ambiguity is rejected", async () => {
  const source = 'import CodeCombo from "./CodeCombo";import Button from "./Button";export default function App(){return <Form><Form.Field label="Code"><CodeCombo /></Form.Field><Form.Button><Button /></Form.Button><Form.Field label="Action"><Button /></Form.Field></Form>}';
  const f = await fixture(source, {
    'src/CodeCombo.tsx': 'export default function CodeCombo(){return <select/>}',
    'src/Button.tsx': 'export default function Button(){return <button/>}',
  });
  try {
    const report = await analyzeProject(f.root);
    const form = report.elements.find((element) => element.tag === "Form")!;
    const combo = report.components.find((component) => component.name === "CodeCombo")!;
    const button = report.components.find((component) => component.name === "Button")!;
    const request = (component: typeof combo) => ({ ...req(form, "insert"), insertComponent: { name: component.name, sourceFile: component.source.file, defaultExported: true } });
    const patch = await createPatch(f.root, request(combo));
    assert.match(patch.after, /<Form\.Field label="New field"><CodeCombo \/><\/Form\.Field><\/Form>/);
    await assert.rejects(createPatch(f.root, request(button)), /unique Form wrapper/);
    assert.equal(await readFile(path.join(f.root, "src/App.tsx"), "utf8"), source);
  } finally { await f.cleanup(); }
});
test("memoized public component names resolve to their implementation and wrapper", async () => {
  const source = 'import InputText from "./InputText";export default function App(){return <Form><Form.Field label="Name"><InputText /></Form.Field></Form>}';
  const f = await fixture(source, { 'src/InputText.tsx': 'import {memo,forwardRef} from "react";const InputTextComponent=forwardRef(({onKeyDown: handler}:any,ref:any)=><input ref={ref} onKeyDown={handler}/>);const InputText=memo(InputTextComponent);export default InputText;' });
  try {
    const report = await analyzeProject(f.root);
    const component = report.components.find((item) => item.name === "InputText" && item.defaultExported)!;
    assert.ok(component);
    assert.ok(component.events.includes("onKeyDown"));
    const usage = report.elements.find((item) => item.tag === "InputText")!;
    assert.equal(usage.componentId, component.id);
    const form = report.elements.find((item) => item.tag === "Form")!;
    const patch = await createPatch(f.root, { ...req(form, "insert"), insertComponent: { name: component.name, sourceFile: component.source.file, defaultExported: true } });
    assert.match(patch.after, /<Form\.Field label="New field"><InputText \/><\/Form\.Field><\/Form>/);
  } finally { await f.cleanup(); }
});
test("aliased destructured callbacks retain the public property name", async () => {
  const f = await fixture('export default function App(){return <main></main>}', {
    'src/Field.tsx': 'export default function Field({onKeyDown: externalOnKeyDown}:{onKeyDown?:()=>void}){return <input onKeyDown={externalOnKeyDown}/>}',
  });
  try {
    const report = await analyzeProject(f.root);
    const component = report.components.find((item) => item.name === "Field")!;
    assert.ok(component.events.includes("onKeyDown"));
    assert.ok(component.props.some((prop) => prop.name === "onKeyDown"));
    assert.ok(!component.props.some((prop) => prop.name === "externalOnKeyDown"));
  } finally { await f.cleanup(); }
});
test("wrapper inference also works for compound components outside forms", async () => {
  const source = 'import Title from "./Title";export default function App(){return <Card><Card.Header><Title /></Card.Header></Card>}';
  const f = await fixture(source, { 'src/Title.tsx': 'export default function Title(){return <h2>Title</h2>}' });
  try {
    const report = await analyzeProject(f.root);
    const card = report.elements.find((item) => item.tag === "Card")!;
    const title = report.components.find((item) => item.name === "Title" && item.exported)!;
    const patch = await createPatch(f.root, { ...req(card, "insert"), insertComponent: { name: title.name, sourceFile: title.source.file, defaultExported: true } });
    assert.match(patch.after, /<Card\.Header><Title \/><\/Card\.Header><\/Card>/);
  } finally { await f.cleanup(); }
});
test("wrapper evidence can use another file without copying dynamic business labels", async () => {
  const source = 'import Form from "./Form";import Combo from "./Combo";export default function App(){return <Form><Form.Field label={labels.code}><Combo /></Form.Field></Form>}';
  const f = await fixture(source, {
    'src/Other.tsx': 'import Form from "./Form";import Combo from "./Combo";export function Other(){return <Form><Form.Field label="Code"><Combo /></Form.Field></Form>}',
    'src/Form.tsx': 'export default function Form({children}:any){return <div>{children}</div>}',
    'src/Combo.tsx': 'export default function Combo(){return <select/>}',
  });
  try {
    const report = await analyzeProject(f.root);
    const form = report.elements.find((item) => item.tag === "Form" && item.source.file === "src/App.tsx")!;
    const combo = report.components.find((item) => item.name === "Combo" && item.exported)!;
    const patch = await createPatch(f.root, { ...req(form, "insert"), insertComponent: { name: combo.name, sourceFile: combo.source.file, defaultExported: true } });
    assert.match(patch.after, /<Form\.Field label="New field"><Combo \/><\/Form\.Field><\/Form>/);
    assert.match(patch.after, /label=\{labels\.code\}/);
  } finally { await f.cleanup(); }
});
test("basic palette inserts into the selected static form and copies a button without an identity", async () => {
  const source = 'export default function App(){const save=()=>{};return <main><form><button onClick={save}>Save</button></form></main>}';
  const f = await fixture(source);
  try {
    const report = await analyzeProject(f.root);
    const form = report.elements.find((element) => element.tag === "form")!;
    for (const tag of ["div", "button", "p", "h2", "section", "input"]) {
      const patch = await createPatch(f.root, { ...req(form, "insert", tag === "button" ? "New button" : "", tag), position: "inside" });
      assert.match(patch.after, new RegExp(`<${tag}(?:>|\\s)`));
      assert.match(patch.after, /<button onClick=\{save\}>Save<\/button>/);
    }
    const button = report.elements.find((element) => element.tag === "button")!;
    const copy = await createPatch(f.root, req(button, "duplicate"));
    assert.equal(copy.after.match(/<button onClick=\{save\}>Save<\/button>/g)?.length, 2);
    assert.equal(await readFile(path.join(f.root, "src/App.tsx"), "utf8"), source);
  } finally { await f.cleanup(); }
});
test("project components insert with imports and existing JSX duplicates with a new nested identity", async () => {
  const source =
    "import Field from './Field';const registry:any={};const{CodeCombo,Form}=registry;export default function App(){return <main><Form><Field name=\"customerId\"><input name=\"customerCode\" /></Field></Form></main>}";
  const f = await fixture(source, {
    "src/Field.tsx":
      "export default function Field({children}:{children:React.ReactNode}){return <label>{children}</label>}",
    "src/DateField.tsx":
      "import{forwardRef,memo}from'react';const DateField=(props:any,ref:any)=><input ref={ref} type=\"date\"/>;const Wrapped=memo(forwardRef(DateField));export default Wrapped;",
    "src/CodeCombo.tsx":
      "export default function CodeCombo(){return <select></select>}",
  });
  try {
    const report = await analyzeProject(f.root);
    const dateField = report.components.find(
      (component) => component.name === "DateField",
    )!;
    assert.equal(dateField.exported, true);
    assert.equal(dateField.defaultExported, true);
    const main = report.elements.find((element) => element.tag === "main")!;
    const inserted = await createPatch(f.root, {
      ...req(main, "insert"),
      position: "inside",
      insertComponent: {
        name: dateField.name,
        sourceFile: dateField.source.file,
        defaultExported: true,
      },
    });
    assert.match(inserted.after, /import DateField from "\.\/DateField";/);
    assert.match(inserted.after, /<DateField \/>/);

    const form = report.elements.find((element) => element.tag === "Form")!;
    assert.ok(form.operations.includes("insert"));
    const codeCombo = report.components.find(
      (component) => component.name === "CodeCombo",
    )!;
    const registryInserted = await createPatch(f.root, {
      ...req(form, "insert"),
      position: "inside",
      insertComponent: {
        name: codeCombo.name,
        sourceFile: codeCombo.source.file,
        defaultExported: true,
      },
    });
    assert.match(registryInserted.after, /<CodeCombo \/>/);
    assert.doesNotMatch(registryInserted.after, /import CodeCombo/);

    const field = report.elements.find((element) => element.tag === "Field")!;
    const input = report.elements.find((element) => element.tag === "input")!;
    await assert.rejects(createPatch(f.root, {
      ...req(field, "duplicate"),
      duplicateProp: {
        elementId: input.id,
        name: "name",
        value: "customerCodeCopy",
      },
    }), /multiple or dynamic identities/);
    const duplicated = await createPatch(f.root, {
      ...req(input, "duplicate"),
      duplicateProp: { elementId: input.id, name: "name", value: "customerCodeCopy" },
    });
    assert.match(
      duplicated.after,
      /<input name="customerCodeCopy" \/>/,
    );
    assert.equal(
      duplicated.after.match(/<Field name="customerId">/g)?.length,
      1,
    );
  } finally {
    await f.cleanup();
  }
});
test("component contracts expose properties, events and callables for direct visual binding", async () => {
  const source = `import React from "react";
type WidgetProps = { mode?: "day" | "month"; disabled?: boolean; onChange?: () => void };
export function Widget({ mode = "day", disabled = false, onChange }: WidgetProps) {
  return <button disabled={disabled} onClick={onChange}>{mode}</button>;
}
export default function App() {
  const handleSave = () => {};
  const handleOther = () => {};
  return <main><Widget mode="day" onChange={handleSave} /></main>;
}`;
  const f = await fixture(source);
  try {
    const report = await analyzeProject(f.root);
    const definition = report.components.find(
      (component) => component.name === "Widget",
    )!;
    assert.deepEqual(
      definition.props.find((prop) => prop.name === "mode")?.options,
      ["day", "month"],
    );
    assert.equal(
      definition.props.find((prop) => prop.name === "disabled")?.defaultValue,
      false,
    );
    assert.equal(
      definition.props.find((prop) => prop.name === "onChange")?.type,
      "() => void",
    );
    assert.ok(definition.events.includes("onChange"));
    const owner = report.components.find((component) => component.name === "App")!;
    assert.ok(owner.callables.includes("handleSave"));
    assert.ok(owner.callables.includes("handleOther"));

    const widget = report.elements.find((element) => element.tag === "Widget")!;
    assert.equal(widget.componentId, definition.id);
    const eventPatch = await createPatch(f.root, {
      ...req(widget, "event", "handleOther", "onChange"),
    });
    assert.match(eventPatch.after, /onChange=\{handleOther\}/);

    const propPatch = await createPatch(f.root, {
      ...req(widget, "prop", true, "disabled"),
    });
    assert.match(propPatch.after, /<Widget disabled=\{true\} mode="day"/);

    await assert.rejects(
      createPatch(f.root, req(widget, "event", "missingHandler", "onChange")),
      /not an existing callable/,
    );
    await assert.rejects(
      createPatch(f.root, req(widget, "event", "handleOther", "onUnknown")),
      /not declared/,
    );
  } finally {
    await f.cleanup();
  }
});
test("insertion appends without rewriting expression children", async () => {
  const source = `import React from "react";
export function Panel({ children }) { return <div className="panel">{children}</div>; }
export default function App() { return <Panel><p>Static child</p></Panel>; }`;
  const f = await fixture(source);
  try {
    const report = await analyzeProject(f.root);
    const implementation = report.elements.find(
      (element) => element.tag === "div",
    )!;
    const usage = report.elements.find((element) => element.tag === "Panel")!;
    assert.equal(implementation.operations.includes("insert"), true);
    assert.equal(usage.operations.includes("insert"), true);
    const patch = await createPatch(f.root, { ...req(implementation, "insert", "Added", "button"), scope: "shared", confirmScope: true });
    assert.match(patch.after, /\{children\}<button>Added<\/button>/);
  } finally {
    await f.cleanup();
  }
});
test("copy into another form preserves its existing contents", async () => {
  const source = `export default function App(){ const save=()=>{}; return <main><form><button onClick={save}>Save</button></form><form><p>Keep</p></form></main> }`;
  const f = await fixture(source);
  try {
    const report = await analyzeProject(f.root);
    const button = report.elements.find((element) => element.tag === "button")!;
    const forms = report.elements.filter((element) => element.tag === "form");
    const patch = await createPatch(f.root, { ...req(button, "duplicate"), targetId: forms[1].id });
    assert.match(patch.after, /<form><p>Keep<\/p><button onClick=\{save\}>Save<\/button><\/form>/);
    assert.equal(patch.after.match(/<button onClick=\{save\}>Save<\/button>/g)?.length, 2);
    assert.equal(await readFile(path.join(f.root, "src/App.tsx"), "utf8"), source);
  } finally { await f.cleanup(); }
});
test("copy refuses a destination in another component", async () => {
  const f = await fixture('function Other(){return <form><p>Other</p></form>} export default function App(){return <form><button>Save</button></form>}');
  try {
    const report = await analyzeProject(f.root);
    const button = report.elements.find((element) => element.tag === "button")!;
    const destination = report.elements.find((element) => element.tag === "form" && element.ownerComponent?.endsWith("#Other"))!;
    await assert.rejects(createPatch(f.root, { ...req(button, "duplicate"), targetId: destination.id }), /same component/);
  } finally { await f.cleanup(); }
});
test("copy rejects identity references rather than silently breaking labels", async () => {
  const source = 'export default function App(){return <main><label id="field" htmlFor="field">Name</label></main>}';
  const f = await fixture(source);
  try {
    const report = await analyzeProject(f.root);
    const label = report.elements.find((item) => item.tag === "label")!;
    await assert.rejects(createPatch(f.root, { ...req(label, "duplicate"), duplicateProp: { elementId: label.id, name: "id", value: "fieldCopy" } }), /identity references/);
    assert.equal(await readFile(path.join(f.root, "src/App.tsx"), "utf8"), source);
  } finally { await f.cleanup(); }
});
test("copy with an identity preserves CRLF source line endings", async () => {
  const source = 'export default function App(){\r\n  return <main>\r\n    <button id="save">Save</button>\r\n  </main>;\r\n}\r\n';
  const f = await fixture(source);
  try {
    const report = await analyzeProject(f.root);
    const button = report.elements.find((item) => item.tag === "button")!;
    const patch = await createPatch(f.root, { ...req(button, "duplicate"), duplicateProp: { elementId: button.id, name: "id", value: "saveCopy" } });
    assert.match(patch.after, /<button id="save">Save<\/button>\r\n    <button id="saveCopy">Save<\/button>/);
    assert.ok(!/(?<!\r)\n/.test(patch.after));
  } finally { await f.cleanup(); }
});
test("insertion and undo leave every other project file byte-identical", async () => {
  const source = 'export default function App(){return <main><section><p>Original</p></section></main>}';
  const f = await fixture(source, { 'src/Other.tsx': 'export const value = "untouched";\r\n', 'src/styles.css': '/* untouched */\r\nbody { color: red; }\r\n' });
  try {
    const files = ["package.json", "src/App.tsx", "src/Other.tsx", "src/styles.css"];
    const before = new Map(await Promise.all(files.map(async (file) => [file, await readFile(path.join(f.root, file))] as const)));
    const report = await analyzeProject(f.root);
    const section = report.elements.find((item) => item.tag === "section")!;
    const patch = await createPatch(f.root, { ...req(section, "insert", "New button", "button"), position: "inside" });
    const checkpoint = await applyPatch(f.root, patch, true);
    for (const file of files.filter((file) => file !== "src/App.tsx"))
      assert.deepEqual(await readFile(path.join(f.root, file)), before.get(file));
    await undoPatch(f.root, checkpoint);
    for (const file of files) assert.deepEqual(await readFile(path.join(f.root, file)), before.get(file));
  } finally { await f.cleanup(); }
});
test("grouped positioning moves multiple source elements atomically and undo restores both", async () => {
  const source =
    'export default function App(){return <main><input name="first" /><input name="second" /></main>}';
  const f = await fixture(source);
  try {
    const report = await analyzeProject(f.root);
    const inputs = report.elements.filter((element) => element.tag === "input");
    assert.equal(inputs.length, 2);
    const patch = await createMultiStylePatch(
      f.root,
      inputs.map((element) => ({
        file: element.source.file,
        elementId: element.id,
        expectedHash: element.hash,
        name: "marginTop",
        value: "-8px",
        scope: "instance" as const,
      })),
    );
    assert.equal((patch.after.match(/marginTop: "-8px"/g) ?? []).length, 2);
    const checkpoint = await applyPatch(f.root, patch, true);
    assert.equal(
      ((await readFile(path.join(f.root, "src/App.tsx"), "utf8")).match(
        /marginTop: "-8px"/g,
      ) ?? []).length,
      2,
    );
    await undoPatch(f.root, checkpoint);
    assert.equal(
      await readFile(path.join(f.root, "src/App.tsx"), "utf8"),
      source,
    );
  } finally {
    await f.cleanup();
  }
});
test("grouped edits keep every object identifiable and accept one hundred objects on both axes", async () => {
  const count = 101;
  const source = `export default function App(){return <main>${Array.from({ length: count }, (_, index) => `<p>Row ${index}</p>`).join("")}<b>End</b></main>}`;
  const f = await fixture(source);
  try {
    const before = (await analyzeProject(f.root)).elements;
    const rows = before.filter((element) => element.tag === "p");
    const requests = (elements: typeof rows) => elements.flatMap((element) => ["marginLeft", "marginTop"].map((name) => ({
      file: element.source.file, elementId: element.id, expectedHash: element.hash, name, value: "5px", scope: "instance" as const,
    })));
    await assert.rejects(createMultiStylePatch(f.root, requests(rows)), /between 2 and 100 objects/);
    const patch = await createMultiStylePatch(f.root, requests(rows.slice(0, 100)));
    await applyPatch(f.root, patch, true);
    const after = (await analyzeProject(f.root)).elements;
    const remap = createIdRemap(before, after, patch);
    const text = (id: string | null) => after.find((element) => element.id === id)?.text;
    for (const index of [0, 1, 50, 99, 100]) assert.equal(text(remap(rows[index]!.id)), `Row ${index}`);

    // The open page shows the source from before or after the edit, depending on the hot update.
    const rendered = new RenderedIds();
    const old = sourceVersion(patch.beforeHash), current = sourceVersion(patch.afterHash), moved = remap(rows[50]!.id)!;
    rendered.apply(patch, before, remap);
    assert.equal(text(rendered.toCurrent(rows[50]!.id, old)), "Row 50");
    assert.equal(rendered.toCurrent(moved, current), moved);
    assert.deepEqual(rendered.toRendered(moved), { [old]: rows[50]!.id });
    const removal = createIdRemap(after, after.filter((element) => element.text !== "Row 50"), {
      file: patch.file, operation: "remove", before: patch.after, after: patch.after.replace(/<p[^>]*>Row 50<\/p>/, ""),
    });
    rendered.apply({ file: patch.file, beforeHash: patch.afterHash, afterHash: "removed-row" }, after, removal);
    assert.equal(rendered.toCurrent(rows[50]!.id, old), null);
    assert.equal(rendered.toCurrent(moved, current), null);
    // Undo returns to the version the page still shows.
    rendered.apply({ file: patch.file, beforeHash: "removed-row", afterHash: patch.afterHash }, after.filter((element) => element.text !== "Row 50"), (id) => id);
    assert.equal(rendered.toCurrent(moved, current), moved);
  } finally {
    await f.cleanup();
  }
});
test("ids of the version that the page still shows survive any number of edits", () => {
  const element = (start: number) => ({ id: `App.tsx:${start}`, source: { file: "App.tsx", start } }) as Parameters<RenderedIds["apply"]>[1][number];
  const run = (shown: string[]) => {
    const rendered = new RenderedIds();
    rendered.shown = new Set(shown);
    for (let step = 0; step < 30; step++)
      rendered.apply({ file: "App.tsx", beforeHash: `v${step}`, afterHash: `v${step + 1}` }, [element(step)], () => `App.tsx:${step + 1}`);
    return rendered;
  };
  assert.equal(run(["v0"]).toCurrent("App.tsx:0", "v0"), "App.tsx:30");
  assert.equal(Object.keys(run(["v0"]).toRendered("App.tsx:30")).length, 13, "other old versions are still dropped");
});
test("direct canvas movement updates both axes of one element atomically", async () => {
  const source =
    'export default function App(){return <main><button>Move me</button></main>}';
  const f = await fixture(source);
  try {
    const report = await analyzeProject(f.root);
    const button = report.elements.find((element) => element.tag === "button")!;
    const patch = await createMultiStylePatch(f.root, [
      {
        file: button.source.file,
        elementId: button.id,
        expectedHash: button.hash,
        name: "marginLeft",
        value: "12px",
        scope: "instance",
      },
      {
        file: button.source.file,
        elementId: button.id,
        expectedHash: button.hash,
        name: "marginTop",
        value: "-4px",
        scope: "instance",
      },
    ]);
    assert.match(patch.after, /marginLeft: "12px"/);
    assert.match(patch.after, /marginTop: "-4px"/);
  } finally {
    await f.cleanup();
  }
});
test("style patch is minimal, type constraints reject unsafe changes and no permission write is rejected", async () => {
  const source =
    'export default function App(){return <div style={{ color: "red", padding: 8 }}><input disabled /></div>}';
  const f = await fixture(source);
  try {
    const r = await analyzeProject(f.root);
    const div = r.elements.find((e) => e.tag === "div")!;
    const p = await createPatch(f.root, req(div, "style", "blue", "color"));
    assert.equal(p.after, source.replace('"red"', '"blue"'));
    const input = r.elements.find((e) => e.tag === "input")!;
    await assert.rejects(
      createPatch(f.root, req(input, "prop", "true", "disabled")),
      /boolean/,
    );
    await assert.rejects(
      createPatch(f.root, {
        ...req(div, "style", "x", "color"),
        expectedHash: hashSource("stale"),
      }),
      /conflict/,
    );
    await chmod(path.join(f.root, "src/App.tsx"), 0o444);
    await assert.rejects(applyPatch(f.root, p, true), /permission/);
  } finally {
    await chmod(path.join(f.root, "src/App.tsx"), 0o644);
    await f.cleanup();
  }
});
test("unknown frameworks, Next router evidence, stories and cancellation are truthful", async () => {
  const f = await fixture("export default function Page(){return <p>Hi</p>}", {
    "app/customers/page.tsx":
      "export default function Page(){return <p>Customers</p>}",
    "src/Button.stories.tsx":
      "export const Default = {args: {disabled: false}};",
  });
  try {
    await writeFile(
      path.join(f.root, "package.json"),
      JSON.stringify({ dependencies: { next: "15", react: "19", antd: "5" } }),
    );
    const r = await analyzeProject(f.root);
    assert.equal(r.detected.framework, "nextjs");
    assert.equal(r.detected.router, "app");
    assert.ok(r.routes.some((p) => p.path === "/customers"));
    assert.ok(r.routes.every((route) => route.previewState === "UNSUPPORTED"));
    assert.equal(r.readiness.state, "UNSUPPORTED");
    assert.equal(r.readiness.previewCommand, null);
    assert.ok(r.stories.includes("src/Button.stories.tsx"));
    assert.ok(r.detected.componentLibraries.includes("antd"));
    const controller = new AbortController();
    controller.abort();
    await assert.rejects(
      analyzeProject(f.root, { signal: controller.signal }),
      /cancelled/,
    );
  } finally {
    await f.cleanup();
  }
});
test("root route App remains instance editable with one render entry; same-name components resolve imports", async () => {
  const f = await fixture(
    "export default function App(){return <main><h1>Heading</h1></main>}",
    {
      "src/main.tsx": "import App from './App'; const root = <App />;",
      "src/other/Button.tsx":
        "export function Button(){return <button>Other</button>}",
      "src/Button.tsx":
        "export function Button(){return <button>Shared</button>}",
      "src/Consumer.tsx":
        "import {Button} from './Button';export function Consumer(){return <Button />}",
    },
  );
  try {
    const r = await analyzeProject(f.root);
    const heading = r.elements.find((e) => e.tag === "h1")!;
    await createPatch(f.root, req(heading, "text", "Updated"));
    const referenced = r.components.find(
      (c) => c.id === "src/Button.tsx#Button",
    )!;
    assert.equal(referenced.references.length, 1);
    assert.equal(
      r.components.find((c) => c.id === "src/other/Button.tsx#Button")
        ?.references.length,
      0,
    );
  } finally {
    await f.cleanup();
  }
});
test("path aliases resolve exact components and exported arrow implementations enforce shared scope", async () => {
  const f = await fixture(
    "import { Button } from '@/components/Button'; export default function App(){return <Button tone=\"calm\">Use</Button>}",
    {
      "tsconfig.json":
        '{"compilerOptions":{"baseUrl":".","paths":{"@/*":["src/*"]}}}',
      "src/components/Button.tsx":
        "type Props={tone:'calm'|'strong';children:string}; export const Button=(props:Props)=><button className=\"base\">{props.children}</button>",
    },
  );
  try {
    const r = await analyzeProject(f.root);
    const usage = r.elements.find((e) => e.tag === "Button")!;
    assert.equal(usage.componentId, "src/components/Button.tsx#Button");
    assert.deepEqual(usage.props.find((p) => p.name === "tone")?.options, [
      "calm",
      "strong",
    ]);
    const implementation = r.elements.find((e) => e.tag === "button")!;
    assert.equal(
      r.components.find((c) => c.id === "src/components/Button.tsx#Button")
        ?.exported,
      true,
    );
    await assert.rejects(
      createPatch(f.root, req(implementation, "prop", "updated", "className")),
      /shared/,
    );
    const shared = await createPatch(f.root, {
      ...req(implementation, "prop", "updated", "className"),
      scope: "shared",
      confirmScope: true,
    });
    assert.equal(shared.impact.knownUsages, 1);
  } finally {
    await f.cleanup();
  }
});
test("static Vite aliases resolve without executing project config", async () => {
  const f = await fixture(
    "import { Button } from '@/components/Button'; export default function App(){return <Button />}",
    {
      "vite.config.js":
        "import path from 'path'; export default {resolve:{alias:{'@':path.resolve(__dirname,'src')}}}; throw new Error('must not execute');",
      "src/components/Button.tsx":
        "export function Button(){return <button>Vite alias</button>}",
    },
  );
  try {
    const r = await analyzeProject(f.root);
    assert.deepEqual(r.detected.aliases, { "@": ["src"] });
    assert.equal(
      r.elements.find((e) => e.tag === "Button")?.componentId,
      "src/components/Button.tsx#Button",
    );
  } finally {
    await f.cleanup();
  }
});
test("local intersection prop contracts expose their safe literal members", async () => {
  const f = await fixture(
    "import Button from './Button'; export default function App(){return <Button variant=\"secondary\">Open</Button>}",
    {
      "src/Button.tsx":
        "type Native={disabled?:boolean};type Props=Native & {variant?:'primary'|'secondary'};export default function Button(props:Props){return <button>{props.variant}</button>}",
    },
  );
  try {
    const r = await analyzeProject(f.root);
    const usage = r.elements.find((e) => e.tag === "Button")!;
    assert.deepEqual(usage.props.find((p) => p.name === "variant")?.options, [
      "primary",
      "secondary",
    ]);
    assert.equal(
      r.components
        .find((c) => c.id === "src/Button.tsx#Button")
        ?.props.find((p) => p.name === "disabled")?.type,
      "boolean",
    );
    const patch = await createPatch(
      f.root,
      req(usage, "prop", "primary", "variant"),
    );
    assert.match(patch.after, /variant="primary"/);
  } finally {
    await f.cleanup();
  }
});
test("UTF-8 BOM and executable permissions survive apply; malformed UTF-8 is isolated safely", async () => {
  const source =
    "\uFEFFexport default function App(){return <h1>Original</h1>}";
  const f = await fixture(source);
  try {
    await chmod(path.join(f.root, "src/App.tsx"), 0o754);
    const originalMode = (await stat(path.join(f.root, "src/App.tsx"))).mode & 0o777;
    if (process.platform !== "win32") assert.equal(originalMode, 0o754);
    const r = await analyzeProject(f.root);
    const patch = await createPatch(
      f.root,
      req(r.elements.find((e) => e.tag === "h1")!, "text", "Changed"),
    );
    const cp = await applyPatch(f.root, patch, true);
    assert.equal((await readFile(path.join(f.root, "src/App.tsx")))[0], 0xef);
    assert.equal(
      (await stat(path.join(f.root, "src/App.tsx"))).mode & 0o777,
      originalMode,
    );
    await undoPatch(f.root, cp);
    assert.equal(
      await readFile(path.join(f.root, "src/App.tsx"), "utf8"),
      source,
    );
    await writeFile(
      path.join(f.root, "src/legacy.tsx"),
      Buffer.from([0xff, 0xfe, 0xfd]),
    );
    await assert.rejects(
      readProjectFile(f.root, "src/legacy.tsx"),
      /src\/legacy\.tsx: Source is not valid UTF-8/,
    );
    const isolated = await analyzeProject(f.root);
    assert.ok(isolated.files.some((file) => file.file === "src/App.tsx"));
    assert.ok(!isolated.files.some((file) => file.file === "src/legacy.tsx"));
    assert.ok(
      isolated.warnings.some((warning) => warning.includes("src/legacy.tsx")),
    );
    assert.equal(isolated.coverage.complete, false);
    assert.ok(isolated.coverage.filesSkipped >= 1);
  } finally {
    await f.cleanup();
  }
});


test("a serialized draft snapshot restores edits and rejects another project", async () => {
  const f = await fixture(SIMPLE);
  try {
    const draft = new SourceDraft(f.root);
    let analysis = await draft.analysis();
    const button = analysis.elements.find((element) => element.tag === "button")!;
    analysis = (await draft.edit(req(button, "text", "Recovered"))).analysis;
    const snapshot = JSON.parse(JSON.stringify(draft.toSnapshot()));
    const restored = await SourceDraft.fromSnapshot(f.root, snapshot);
    assert.equal(restored.count, 1);
    assert.equal(restored.canRedo, false);
    const restoredAnalysis = await restored.analysis();
    assert.ok(restoredAnalysis.elements.some((element) => element.text === "Recovered"));
    assert.equal(await readFile(path.join(f.root, "src/App.tsx"), "utf8"), SIMPLE);
    await assert.rejects(() => SourceDraft.fromSnapshot("/tmp/other-project", snapshot), /another project/);
  } finally {
    await f.cleanup();
  }
});


test("compound member assignments resolve Form.Field as a component contract", async () => {
  const source = 'import Form from "./Form";import CodeCombo from "./CodeCombo";export default function App(){return <main><Form><Form.Field label="Branch No"><CodeCombo /></Form.Field></Form></main>}';
  const f = await fixture(source, {
    'src/Form.jsx': 'function Form({children}){return <div>{children}</div>} Form.Field=({label,children})=><div><label>{label}</label>{children}</div>;export default Form;',
    'src/CodeCombo.jsx': 'export default function CodeCombo(){return <select/>}',
  });
  try {
    const report = await analyzeProject(f.root);
    const compound = report.components.find((component) => component.name === "Form.Field");
    assert.ok(compound, "Form.Field component should be discovered");
    assert.ok(compound!.props.some((prop) => prop.name === "label"));
    const field = report.elements.find((element) => element.tag === "Form.Field")!;
    assert.equal(field.componentId, compound!.id);
    assert.notEqual(field.editability, "UNRESOLVED");
    const combo = report.elements.find((element) => element.tag === "CodeCombo")!;
    assert.equal(combo.parentId, field.id);
  } finally {
    await f.cleanup();
  }
});
test("several objects are removed in one draft step and one undo restores them", async () => {
  const source = 'export default function App(){return <main><p>One</p><section><p>Inner</p></section><p>Two</p><p>{Date.now()}</p></main>}';
  const f = await fixture(source);
  try {
    const report = await analyzeProject(f.root);
    const item = (element: (typeof report.elements)[number]) => ({
      file: element.source.file, elementId: element.id, expectedHash: element.hash, scope: "instance" as const,
    });
    const one = report.elements.find((element) => element.text === "One")!;
    const inner = report.elements.find((element) => element.text === "Inner")!;
    const section = report.elements.find((element) => element.tag === "section")!;
    const draft = new SourceDraft(f.root);
    // The nested paragraph goes with its section instead of being removed twice.
    const result = await draft.removeGroup([item(one), item(section), item(inner)]);
    assert.equal(result.patch.after, source.replace("<p>One</p>", "").replace("<section><p>Inner</p></section>", ""));
    assert.equal(draft.count, 1);
    await draft.undo();
    assert.equal(draft.sources.size, 0);
    await assert.rejects(draft.removeGroup([{ ...item(one), expectedHash: "stale" }, item(section)]), /changed externally/);
    const root = report.elements.find((element) => element.tag === "main")!;
    await assert.rejects(draft.removeGroup([item(one), item(root)]), /cannot be removed/);
    assert.equal(draft.count, 0);
  } finally { await f.cleanup(); }
});

test("a selection is copied in one step, next to itself or into a container, and every object stays identifiable", async () => {
  const source = `export default function App(){
  return <main>
    <section><b>One</b><i>Two</i></section>
    <p>Three</p>
    <p>Four</p>
    <aside id="only">Five</aside>
    <ul></ul>
  </main>
}`;
  const f = await fixture(source);
  try {
    const before = (await analyzeProject(f.root)).elements;
    const find = (tag: string, text?: string) => before.find((element) => element.tag === tag && (text === undefined || element.text === text))!;
    const item = (element: (typeof before)[number]) => ({ file: element.source.file, elementId: element.id, expectedHash: element.hash, scope: "instance" as const });
    const section = find("section"), one = find("b"), three = find("p", "Three"), four = find("p", "Four");

    // The object inside the selected section goes along with it.
    const patch = await createMultiDuplicatePatch(f.root, [item(four), item(one), item(section)]);
    assert.match(patch.after, /<section><b>One<\/b><i>Two<\/i><\/section>\n {4}<section><b>One<\/b><i>Two<\/i><\/section>\n {4}<p>Three<\/p>\n {4}<p>Four<\/p>\n {4}<p>Four<\/p>\n/);
    assert.deepEqual(patch.created!.map(([start, end]) => patch.after.slice(start, end)), ["<section><b>One</b><i>Two</i></section>", "<p>Four</p>"]);
    await applyPatch(f.root, patch, true);
    const after = (await analyzeProject(f.root)).elements;
    const remap = createIdRemap(before, after, patch);
    for (const element of before) {
      const next = after.find((candidate) => candidate.id === remap(element.id));
      assert.deepEqual([next?.tag, next?.text], [element.tag, element.text]);
    }
    for (const [start] of patch.created!) assert.ok(after.some((element) => element.id === `${patch.file}:${start}`));
    // Undo takes the copies away and gives the originals their old ids back.
    const undo = createIdRemap(after, before, { file: patch.file, before: patch.after, after: patch.before, operation: "duplicate", removed: patch.created });
    for (const element of before) assert.equal(undo(remap(element.id)), element.id);
    assert.equal(undo(`${patch.file}:${patch.created![0]![0]}`), null);
    await writeFile(path.join(f.root, "src/App.tsx"), source);

    const pasted = await createMultiDuplicatePatch(f.root, [item(four), item(three)], section.id);
    assert.match(pasted.after, /<i>Two<\/i><p>Three<\/p>\n<p>Four<\/p><\/section>/);
    await assert.rejects(createMultiDuplicatePatch(f.root, [item(three), item(four)], find("ul").id), /li children only/);
    await assert.rejects(createMultiDuplicatePatch(f.root, [item(three), item(section)], section.id), /outside the copied component/);
    await assert.rejects(createMultiDuplicatePatch(f.root, [item(three), item(find("aside"))]), /has an id, name, or key/);
    await assert.rejects(createMultiDuplicatePatch(f.root, [item(three)]), /between 2 and 100/);
  } finally { await f.cleanup(); }
});
test("an element goes right before or after a written one, also beside a list that code draws", async () => {
  const f = await fixture(`export default function App(){
  return <main>
    {[1, 2].map((n) => <b key={n}>{n}</b>)}
    <p>Text</p>
  </main>
}`);
  try {
    const { elements } = await analyzeProject(f.root);
    const p = elements.find((element) => element.tag === "p")!;
    const place = (element: (typeof elements)[number], position: "before" | "after") =>
      createPatch(f.root, { ...req(element, "insert"), name: "h2", value: "New", position });
    assert.match((await place(p, "before")).after, /\)\}\n {4}<h2>New<\/h2>\n {4}<p>Text<\/p>\n {2}<\/main>/);
    assert.match((await place(p, "after")).after, /<p>Text<\/p>\n {4}<h2>New<\/h2>\n {2}<\/main>/);
    await assert.rejects(place(elements.find((element) => element.tag === "b")!, "after"), /Dynamic or repeated/);
    await assert.rejects(place(elements.find((element) => element.tag === "main")!, "after"), /JSX container/);
  } finally { await f.cleanup(); }
});
test("a new style property is written like the ones around it", async () => {
  const f = await fixture(`export default function App(){return <main><p style={{ color: "red" }}>A</p><b style={{}}>B</b><i style={{ color: "red", }}>C</i></main>}`);
  try {
    const { elements } = await analyzeProject(f.root);
    const style = async (tag: string) => (await createPatch(f.root, { ...req(elements.find((element) => element.tag === tag)!, "style"), name: "width", value: "10px" })).after;
    assert.match(await style("p"), /<p style=\{\{ color: "red", width: "10px" \}\}>/);
    assert.match(await style("b"), /<b style=\{\{ width: "10px" \}\}>/);
    assert.match(await style("i"), /<i style=\{\{ color: "red", width: "10px", \}\}>/);
  } finally { await f.cleanup(); }
});

test("text wrapping styles are written only with safe values", async () => {
  const f = await fixture('export default function App(){return <main><img src="/a.png" alt="A" /></main>}');
  try {
    const image = (await analyzeProject(f.root)).elements.find((element) => element.tag === "img")!;
    const style = (name: string, value: string | number) => createPatch(f.root, req(image, "style", value, name));
    for (const [name, value] of [["float", "left"], ["clear", "both"], ["shapeOutside", 'url("/a.png")'], ["shapeOutside", "polygon(0% 0%, 100% 0%, 50% 100%)"], ["shapeOutside", "margin-box"],
      ["shapeMargin", 8], ["shapeMargin", "0.5rem"], ["zIndex", -1], ["zIndex", "auto"], ["verticalAlign", "middle"]] as const)
      assert.match((await style(name, value)).after, new RegExp(`${name}: `), `${name} ${value}`);
    for (const [name, value] of [["float", "center"], ["clear", "all"], ["shapeOutside", 'url("a.png"); color: red'], ["shapeOutside", "url(javascript:alert(1))"], ["shapeOutside", "paint(x)"],
      ["shapeMargin", -2], ["shapeMargin", "calc(1px)"], ["zIndex", 1.5], ["zIndex", "9999999"], ["verticalAlign", "12px"]] as const)
      await assert.rejects(() => style(name, value), /Allowed style values/, `${name} ${value}`);
  } finally { await f.cleanup(); }
});
test("a wrap choice is recognised from the styles it wrote, and the next choice takes them back", () => {
  const own: Record<string, StyleValue> = { color: "red", marginRight: 4 };
  const read = (name: string) => own[name];
  for (const choice of ["square", "tight", "topBottom", "inline", "behind", "front", "square", "front", "tight"] as const) {
    for (const [name, value] of wrapStyles(choice, read, 'url("/a.png")')) own[name] = value;
    assert.equal(wrapChoice(read), choice);
    assert.equal(own.color, "red");
    assert.equal(own.marginRight, 4);
  }
  assert.equal(wrapChoice(() => undefined), undefined);
  assert.equal(wrapChoice((name) => name === "float" ? null : undefined), null);
  assert.ok(!wrapStyles("front", () => undefined, null, true).some(([name]) => name === "position"));
  assert.equal(outlineUrl("/a.png"), 'url("/a.png")');
  for (const src of [undefined, 4, "data:image/png;base64,AA==", 'x") red', "a b.png", "javascript:alert(1)"]) assert.equal(outlineUrl(src), null, String(src));
});

const added = (patch: { after: string; created?: Array<[number, number]> }) => patch.created!.map(([start, end]) => patch.after.slice(start, end));
const PAGE = 'import { useState } from "react";\n\nexport default function App() {\n  return (\n    <main>\n      <p>Keep</p>\n    </main>\n  );\n}\n';
const PNG = "not checked, only its name and place are";

test("lists, choices and tables are written with content of their own, readable in source", async () => {
  const f = await fixture(PAGE);
  try {
    const main = (await analyzeProject(f.root)).elements.find((element) => element.tag === "main")!;
    const insert = (name: string, value: string, extra: Partial<PatchRequest> = {}) => createPatch(f.root, { ...req(main, "insert", value, name), ...extra });
    const list = await insert("ul", "One\n\n Two <b> {x} \n");
    assert.equal(list.after, PAGE.replace("    </main>", "      <ul>\n        <li>One</li>\n        <li>Two &lt;b&gt; &#123;x&#125;</li>\n      </ul>\n    </main>"));
    assert.deepEqual(added(list), ["<ul>\n        <li>One</li>\n        <li>Two &lt;b&gt; &#123;x&#125;</li>\n      </ul>"]);
    assert.match((await insert("select", "A\r\nB")).after, /<select>\n {8}<option>A<\/option>\n {8}<option>B<\/option>\n {6}<\/select>/);
    const table = (await insert("table", "Name | Amount\nRent|5|extra\nFood")).after;
    assert.equal(table.match(/<th>/g)!.length, 3);
    assert.deepEqual([...table.matchAll(/<td>(.*?)<\/td>/g)].map((match) => match[1]), ["Rent", "5", "extra", "Food", "", ""]);
    assert.match(table, /<table>\n {8}<thead>\n {10}<tr>\n {12}<th>Name<\/th>/);
    assert.match((await insert("table", "Only a header")).after, /<\/thead>\n {6}<\/table>/);
    await assert.rejects(insert("table", Array(13).fill("x").join("|")), /12 columns/);
    await assert.rejects(insert("ul", Array(51).fill("x").join("\n")), /50 lines/);

    // The words of a box to tick are part of its label, and React wants the text of a textarea in a property.
    const box = await insert("input", "I agree", { insertProps: [{ name: "type", value: "checkbox" }] });
    assert.deepEqual(added(box), ['<label><input type="checkbox" /> I agree</label>']);
    assert.deepEqual(added(await insert("textarea", 'Say "hi"', { insertProps: [{ name: "rows", value: 3 }] })), ['<textarea rows={3} defaultValue="Say &quot;hi&quot;" />']);
    assert.deepEqual(added(await insert("input", "ignored")), ["<input />"]);

    // Every new element is valid source, and can be found and edited afterwards.
    await applyPatch(f.root, await insert("table", "Name|Amount\nRent|5"), true);
    const row = (await analyzeProject(f.root)).elements.filter((element) => element.tag === "tr").at(-1)!;
    const second = await createPatch(f.root, req(row, "duplicate"));
    assert.equal(second.after.match(/<td>Rent<\/td>/g)!.length, 2);
    const table2 = (await analyzeProject(f.root)).elements.find((element) => element.tag === "table")!;
    await assert.rejects(createPatch(f.root, req(table2, "insert", "New", "button")), /structured container/);
  } finally { await f.cleanup(); }
});

test("an element added on a line with others adds no line breaks around it", async () => {
  const source = "export default function App(){return <main><p>A</p></main>}";
  const f = await fixture(source);
  try {
    const elements = (await analyzeProject(f.root)).elements;
    const inside = await createPatch(f.root, req(elements.find((element) => element.tag === "main")!, "insert", "One\nTwo", "ol"));
    assert.equal(inside.after, source.replace("</main>", "<ol>\n  <li>One</li>\n  <li>Two</li>\n</ol></main>"));
    const paragraph = elements.find((element) => element.tag === "p")!;
    const before = await createPatch(f.root, { ...req(paragraph, "insert", "Yes", "input"), position: "before", insertProps: [{ name: "type", value: "radio" }] });
    assert.equal(before.after, source.replace("<p>", '<label><input type="radio" /> Yes</label><p>'));
    assert.deepEqual(added(before), ['<label><input type="radio" /> Yes</label>']);
    await assert.rejects(createPatch(f.root, req(paragraph, "insert", "x", "table")), /Invalid HTML nesting/);
  } finally { await f.cleanup(); }
});

test("a picture from public is used by its address, and any other one by an import", async () => {
  const f = await fixture(PAGE, { "public/brand/logo kecil.png": PNG, "src/assets/hero-image.svg": PNG, "src/assets/2026.webp": PNG, "src/public/x.png": PNG });
  try {
    const main = (await analyzeProject(f.root)).elements.find((element) => element.tag === "main")!;
    const insert = (image: string) => createPatch(f.root, { ...req(main, "insert", undefined, "img"), image, insertProps: [{ name: "alt", value: "Logo" }] });
    const open = await insert("public/brand/logo kecil.png");
    assert.equal(open.after, PAGE.replace("    </main>", '      <img src="/brand/logo%20kecil.png" alt="Logo" />\n    </main>'));
    const own = await insert("src/assets/hero-image.svg");
    assert.equal(own.after, PAGE.replace('"react";\n', '"react";\nimport heroImage from "./assets/hero-image.svg";\n').replace("    </main>", '      <img src={heroImage} alt="Logo" />\n    </main>'));
    assert.deepEqual(added(own), ['<img src={heroImage} alt="Logo" />']);
    assert.deepEqual(added(await insert("src/assets/2026.webp")), ['<img src={image2026} alt="Logo" />']);
    assert.match((await insert("src/public/x.png")).after, /import xImage from "\.\/public\/x\.png"/, "only the public folder next to package.json is served");

    await assert.rejects(insert("src/App.tsx"), /PNG, JPEG/);
    await assert.rejects(insert("../logo.png"), /Invalid project-relative path/);
    await assert.rejects(insert("public/missing.png"), /ENOENT/);
    await assert.rejects(insert(5 as never), /Choose a picture/);
    await assert.rejects(createPatch(f.root, { ...req(main, "insert", "x", "p"), image: "public/brand/logo kecil.png" }), /Only an img/);
    if (process.platform !== "win32") {
      await symlink(path.join(f.root, "public/brand/logo kecil.png"), path.join(f.root, "public/link.png"));
      await assert.rejects(insert("public/link.png"), /Symlink/);
    }
  } finally { await f.cleanup(); }
});

test("another picture replaces the first one, and its unused import goes away", async () => {
  const source = '"use client";\r\nimport first from "./first.png";\r\nimport { pick } from "./pick";\r\nexport default function App(){return <main><img src={first} alt="A" /><img alt="B" /><img src={pick()} alt="C" /></main>}\r\n';
  const f = await fixture(source, { "src/first.png": PNG, "src/second.png": PNG, "public/open.png": PNG, "src/pick.ts": "export const pick = () => '';" });
  try {
    const picture = async (alt: string) => (await analyzeProject(f.root)).elements.find((element) => element.props.some((prop) => prop.name === "alt" && prop.value === alt))!;
    const change = async (alt: string, image: string) => createPatch(f.root, { ...req(await picture(alt), "prop", undefined, "src"), image });
    assert.equal((await change("A", "public/open.png")).after, source.replace('import first from "./first.png";\r\n', "").replace("{first}", '"/open.png"'));
    const imported = await change("A", "src/second.png");
    assert.equal(imported.after, source.replace('import first from "./first.png";\r\n', "").replace('"./pick";', '"./pick";\r\nimport secondImage from "./second.png";').replace("{first}", "{secondImage}"));
    // The same picture again shares the import that is there.
    await applyPatch(f.root, await change("B", "src/first.png"), true);
    assert.match(await readFile(path.join(f.root, "src/App.tsx"), "utf8"), /<img src=\{first\} alt="B" \/>/);
    assert.match((await change("A", "public/open.png")).after, /import first from/, "the other picture still needs it");
    await assert.rejects(change("C", "public/open.png"), /Code chooses this picture/);
  } finally { await f.cleanup(); }
});

test("a picture is not mistaken for another value with the name of its import", async () => {
  const source = `import logo from "./logo.png";
export const Other = () => <img src={logo} alt="O" />;
export function Card({ logo }: { logo: string }){return <img src={logo} alt="C" />}
export default function App(){const logo = "/other.png"; return <main><img src={logo} alt="A" /></main>}
`;
  const f = await fixture(source, { "src/logo.png": PNG, "src/second.png": PNG });
  try {
    const find = async (tag: string, alt?: string) => (await analyzeProject(f.root)).elements.find((element) =>
      element.tag === tag && (!alt || element.props.some((prop) => prop.name === "alt" && prop.value === alt)))!;
    const add = async () => createPatch(f.root, { ...req(await find("main"), "insert", undefined, "img"), image: "src/logo.png" });
    const first = await add();
    assert.equal(first.after, source.replace('"./logo.png";', '"./logo.png";\nimport logoImage from "./logo.png";').replace("</main>", "<img src={logoImage} /></main>"));
    await applyPatch(f.root, first, true);
    const second = await add();
    assert.equal(second.after.match(/import /g)!.length, 2, "the second name is shared");
    assert.equal(second.after.match(/src=\{logoImage\}/g)!.length, 2);

    const change = async (alt: string) => createPatch(f.root, { ...req(await find("img", alt), "prop", undefined, "src"), image: "src/second.png", ...(alt === "A" ? {} : { scope: "shared", confirmScope: true }) });
    assert.match((await change("O")).after, /<img src=\{secondImage\} alt="O" \/>/);
    for (const alt of ["A", "C"]) await assert.rejects(change(alt), /Code chooses this picture/, alt);
  } finally { await f.cleanup(); }
});

test("a box to tick with its words stays out of a button, like any other field", async () => {
  const source = "export default function App(){return <main><button>Go</button><button><span>A</span></button></main>}";
  const f = await fixture(source);
  try {
    const elements = (await analyzeProject(f.root)).elements;
    const box = (element: JsxElement, extra: Partial<PatchRequest> = {}) =>
      createPatch(f.root, { ...req(element, "insert", "Yes", "input"), insertProps: [{ name: "type", value: "checkbox" }], ...extra });
    await assert.rejects(box(elements.find((element) => element.tag === "button")!), /cannot be nested in a button/);
    await assert.rejects(box(elements.find((element) => element.tag === "span")!, { position: "after" }), /cannot be nested in a button/);
    assert.match((await box(elements.find((element) => element.tag === "main")!)).after, /<label><input type="checkbox" \/> Yes<\/label><\/main>/);
  } finally { await f.cleanup(); }
});

test("the first import of a file goes after its directives, and Next.js pictures give their address", async () => {
  const source = '"use client";\nexport default function Page(){return <main></main>}\n';
  const f = await fixture("export default function App(){return <p/>}", { "app/page.tsx": source, "app/logo.png": PNG });
  try {
    await writeFile(path.join(f.root, "package.json"), JSON.stringify({ name: "next-fixture", dependencies: { react: "19.0.0", next: "16.0.0" } }));
    const main = (await analyzeProject(f.root)).elements.find((element) => element.tag === "main")!;
    const patch = await createPatch(f.root, { ...req(main, "insert", undefined, "img"), image: "app/logo.png" });
    assert.equal(patch.after, source.replace('client";\n', 'client";\nimport logoImage from "./logo.png";\n').replace("</main>", "<img src={logoImage.src} /></main>"));
  } finally { await f.cleanup(); }
});

test("the picture list skips generated folders, hidden files and links", async () => {
  const f = await fixture(PAGE, { "public/a.png": PNG, "src/deep/er/b.SVG": PNG, "node_modules/x/c.png": PNG, "dist/d.png": PNG, ".hidden/e.png": PNG, "src/notes.txt": PNG });
  try {
    if (process.platform !== "win32") await symlink(os.tmpdir(), path.join(f.root, "src/outside"));
    assert.deepEqual(await listProjectImages(f.root), { images: [{ file: "public/a.png", size: PNG.length }, { file: "src/deep/er/b.SVG", size: PNG.length }], truncated: false });
    assert.equal(await readProjectImage(f.root, "public/a.png"), `data:image/png;base64,${Buffer.from(PNG).toString("base64")}`);
    await assert.rejects(readProjectImage(f.root, "src/notes.txt"), /PNG, JPEG/);
  } finally { await f.cleanup(); }
});
