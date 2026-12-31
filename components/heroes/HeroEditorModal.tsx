"use client";

import { motion, useReducedMotion } from "framer-motion";
import { useRef, useState } from "react";
import type { Hero, HeroSkill } from "@/lib/types";

type EditorTab = "basics" | "skills" | "equip";

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const PORTRAIT_SIZE = 256;

/**
 * Crops any uploaded image into a 256×256 square (top-biased for portraits)
 * and compresses it to a compact WebP data URL (falls back to JPEG).
 */
async function compressPortraitToDataUrl(file: File): Promise<{ dataUrl: string; kb: number }> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Please select an image file (PNG, JPG, WebP, etc.).");
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error("Image is too large (max 10 MB).");
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new window.Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not read that image."));
      el.src = objectUrl;
    });

    const sw = img.naturalWidth || img.width;
    const sh = img.naturalHeight || img.height;
    if (!sw || !sh) throw new Error("Invalid image dimensions.");

    const side = Math.min(sw, sh);
    const sx = (sw - side) / 2;
    // Slight top bias so hero faces/heads aren't cropped off
    const sy = Math.max(0, Math.min(sh - side, (sh - side) * 0.2));

    const canvas = document.createElement("canvas");
    canvas.width = PORTRAIT_SIZE;
    canvas.height = PORTRAIT_SIZE;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas is unavailable in this browser.");
    ctx.drawImage(img, sx, sy, side, side, 0, 0, PORTRAIT_SIZE, PORTRAIT_SIZE);

    let dataUrl = canvas.toDataURL("image/webp", 0.82);
    if (!dataUrl.startsWith("data:image/webp")) {
      dataUrl = canvas.toDataURL("image/jpeg", 0.84);
    }
    const kb = Math.round(((dataUrl.length * 3) / 4) / 1024);
    return { dataUrl, kb };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

interface HeroEditorModalProps {
  initialHero: Hero;
  isNew: boolean;
  isBuiltInOverridden: boolean;
  existingIds: Set<string>;
  onSave: (hero: Hero) => void;
  onDelete: (id: string) => void;
  onResetHero?: (id: string) => void;
  onClose: () => void;
}

function slugify(s: string): string {
  return s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

function emptySkill(): HeroSkill {
  return { name: "", tag: null, effect: "" };
}

export function HeroEditorModal({
  initialHero,
  isNew,
  isBuiltInOverridden,
  existingIds,
  onSave,
  onDelete,
  onResetHero,
  onClose
}: HeroEditorModalProps) {
  const reduced = useReducedMotion();
  const [tab, setTab] = useState<EditorTab>("basics");
  const [name, setName] = useState(initialHero.name || "");
  const [id, setId] = useState(initialHero.id || "");
  const [title, setTitle] = useState(initialHero.title || "");
  const [season, setSeason] = useState(initialHero.season || "S8");
  const [tier, setTier] = useState(initialHero.tier || "SSR");
  const [troopType, setTroopType] = useState(initialHero.troopType || "Shield");
  const [rolesText, setRolesText] = useState((initialHero.roles || []).join(", "));
  const [spin, setSpin] = useState(Boolean(initialHero.reinforcementSpin));
  const [image, setImage] = useState(initialHero.image || "");

  const [atk, setAtk] = useState(initialHero.stats?.arrestAtk != null ? String(initialHero.stats.arrestAtk) : "");
  const [def, setDef] = useState(initialHero.stats?.arrestDef != null ? String(initialHero.stats.arrestDef) : "");
  const [hp, setHp] = useState(initialHero.stats?.arrestHp != null ? String(initialHero.stats.arrestHp) : "");
  const [warPct, setWarPct] = useState(
    initialHero.warTroopAtkDefPct != null ? String(initialHero.warTroopAtkDefPct) : ""
  );

  const [warSkills, setWarSkills] = useState<HeroSkill[]>(
    initialHero.skills?.war?.length ? initialHero.skills.war.map((s) => ({ ...s })) : [emptySkill()]
  );
  const [arrestSkills, setArrestSkills] = useState<HeroSkill[]>(
    initialHero.skills?.arrest?.length ? initialHero.skills.arrest.map((s) => ({ ...s })) : []
  );

  const [eqName, setEqName] = useState(initialHero.exclusiveEquipment?.name || "");
  const [eqWarName, setEqWarName] = useState(initialHero.exclusiveEquipment?.war?.name || "");
  const [eqWarEffect, setEqWarEffect] = useState(initialHero.exclusiveEquipment?.war?.effect || "");
  const [eqArrName, setEqArrName] = useState(initialHero.exclusiveEquipment?.arrest?.name || "");
  const [eqArrEffect, setEqArrEffect] = useState(initialHero.exclusiveEquipment?.arrest?.effect || "");

  const [shardsText, setShardsText] = useState((initialHero.shardSources || []).join(", "));
  const [bestWay, setBestWay] = useState(initialHero.bestWayToObtain || "");
  const [note, setNote] = useState(initialHero.note || "");
  const [err, setErr] = useState("");
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoInfo, setPhotoInfo] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handlePhotoFile = async (file: File | null | undefined) => {
    if (!file) return;
    setErr("");
    setPhotoBusy(true);
    setPhotoInfo("");
    try {
      const { dataUrl, kb } = await compressPortraitToDataUrl(file);
      setImage(dataUrl);
      setPhotoInfo(`Ready (${PORTRAIT_SIZE}×${PORTRAIT_SIZE}, ~${kb} KB)`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not process image.");
    } finally {
      setPhotoBusy(false);
    }
  };

  const parseOptNum = (v: string): number | null => {
    const clean = v.replace(/,/g, "").trim();
    if (!clean) return null;
    const n = Number(clean);
    return Number.isFinite(n) ? n : null;
  };

  const handleSubmit = () => {
    const cleanName = name.trim();
    if (!cleanName) {
      setErr("Enter a hero name.");
      setTab("basics");
      return;
    }
    const cleanId = isNew ? slugify(id || cleanName) : initialHero.id;
    if (!cleanId) {
      setErr("Enter a valid hero ID (letters, numbers, dashes).");
      setTab("basics");
      return;
    }
    if (isNew && existingIds.has(cleanId)) {
      setErr(`A hero with ID "${cleanId}" already exists.`);
      setTab("basics");
      return;
    }

    const atkN = parseOptNum(atk);
    const defN = parseOptNum(def);
    const hpN = parseOptNum(hp);
    const stats =
      atkN !== null || defN !== null || hpN !== null
        ? {
            ...(atkN !== null ? { arrestAtk: atkN } : {}),
            ...(defN !== null ? { arrestDef: defN } : {}),
            ...(hpN !== null ? { arrestHp: hpN } : {})
          }
        : null;

    const cleanWar = warSkills
      .map((s) => ({
        name: s.name.trim(),
        tag: s.tag?.trim() || null,
        effect: s.effect.trim()
      }))
      .filter((s) => s.name || s.effect);

    const cleanArrest = arrestSkills
      .map((s) => ({
        name: s.name.trim(),
        tag: s.tag?.trim() || null,
        effect: s.effect.trim()
      }))
      .filter((s) => s.name || s.effect);

    const hasEq = eqName.trim() || eqWarEffect.trim() || eqArrEffect.trim() || eqWarName.trim() || eqArrName.trim();
    const exclusiveEquipment = hasEq
      ? {
          name: eqName.trim() || null,
          war: eqWarName.trim() || eqWarEffect.trim() ? { name: eqWarName.trim() || null, effect: eqWarEffect.trim() || null } : null,
          arrest: eqArrName.trim() || eqArrEffect.trim() ? { name: eqArrName.trim() || null, effect: eqArrEffect.trim() || null } : null
        }
      : null;

    const roles = rolesText
      .split(",")
      .map((r) => r.trim())
      .filter(Boolean);

    const shardSources = shardsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    const saved: Hero = {
      id: cleanId,
      name: cleanName,
      title: title.trim() || undefined,
      season: season.trim().toUpperCase() || "S1",
      tier: tier.trim() || undefined,
      troopType: troopType.trim() || "Shield",
      roles,
      reinforcementSpin: spin,
      highlight: initialHero.highlight ?? null,
      stats,
      warTroopAtkDefPct: parseOptNum(warPct),
      skills: {
        war: cleanWar,
        arrest: cleanArrest
      },
      exclusiveEquipment,
      shardSources: shardSources.length ? shardSources : null,
      bestWayToObtain: bestWay.trim() || null,
      note: note.trim() || null,
      image: image.trim()
    };

    onSave(saved);
  };

  const updateSkill = (
    kind: "war" | "arrest",
    idx: number,
    patch: Partial<HeroSkill>
  ) => {
    const setter = kind === "war" ? setWarSkills : setArrestSkills;
    setter((prev) => prev.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  };

  const removeSkill = (kind: "war" | "arrest", idx: number) => {
    const setter = kind === "war" ? setWarSkills : setArrestSkills;
    setter((prev) => prev.filter((_, i) => i !== idx));
  };

  return (
    <motion.div
      className="pmodal"
      role="dialog"
      aria-modal="true"
      aria-label={isNew ? "Add new hero" : `Edit ${initialHero.name}`}
      initial={reduced ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={reduced ? undefined : { opacity: 0 }}
      transition={{ duration: 0.16 }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <motion.div
        className="hf-box hr-ed-box"
        initial={reduced ? false : { opacity: 0, scale: 0.94, y: 18 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={reduced ? undefined : { opacity: 0, scale: 0.95, y: 12 }}
        transition={{ type: "spring", stiffness: 340, damping: 28 }}
      >
        <div className="hf-sticky-top">
          <div className="hr-ed-title-wrap">
            <span className="hf-kicker">{isNew ? "NEW HERO ENTRY" : "ADMIN HERO EDITOR"}</span>
            <h2 className="hf-name" style={{ fontSize: "clamp(1.6rem, 4vw, 2.2rem)" }}>
              {isNew ? "Add Hero" : `Edit ${initialHero.name}`}
            </h2>
          </div>
          <button type="button" className="hf-close" aria-label="Close editor" onClick={onClose}>
            ×
          </button>
        </div>

        <p className="hr-ed-note">
          Changes save locally in this browser. Use <strong>Export JSON</strong> in the Admin strip to replace <code>data/heroes.json</code> for all players.
        </p>

        <div className="hr-ed-tabs" role="tablist" aria-label="Hero editor sections">
          {(
            [
              ["basics", "Basics & Stats"],
              ["skills", "War & Arrest Skills"],
              ["equip", "Ex. Equip & Obtain"]
            ] as Array<[EditorTab, string]>
          ).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={tab === k}
              className={`hr-sp ${tab === k ? "active" : ""}`}
              onClick={() => setTab(k)}
            >
              {lbl}
            </button>
          ))}
        </div>

        {err && <div className="hf-incomplete" role="alert">{err}</div>}

        {tab === "basics" && (
          <div className="hr-ed-form">
            <div
              className={`hr-ed-photo-drop ${dragOver ? "is-drag" : ""}`}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                void handlePhotoFile(e.dataTransfer.files?.[0]);
              }}
            >
              <div className="hr-ed-photo-prev">
                {image ? (
                  <img src={image} alt={name || "Hero portrait preview"} width={96} height={96} />
                ) : (
                  <span className="hr-img-fallback" style={{ fontSize: "2.1rem" }}>
                    {(name || "?").slice(0, 1).toUpperCase()}
                  </span>
                )}
              </div>
              <div className="hr-ed-photo-info">
                <div className="hr-ed-sub">Hero Portrait</div>
                <p className="hr-ed-photo-hint">
                  Drop a photo here or upload from your phone/PC. Auto-cropped to 256×256 WebP and saved in this browser (included in Export heroes.json).
                </p>
                <div className="hr-ed-photo-btns">
                  <button
                    type="button"
                    className="hr-act-btn on"
                    disabled={photoBusy}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    {photoBusy ? "Processing…" : image ? "Change Photo" : "Upload Photo"}
                  </button>
                  {image && (
                    <button
                      type="button"
                      className="hr-act-btn"
                      onClick={() => {
                        setImage("");
                        setPhotoInfo("");
                      }}
                    >
                      Remove
                    </button>
                  )}
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={(e) => {
                      void handlePhotoFile(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                </div>
                {photoInfo && <span className="hr-ed-photo-ok">{photoInfo}</span>}
              </div>
            </div>

            <div className="hr-ed-grid-2">
              <label>
                Hero Name *
                <input
                  value={name}
                  placeholder="e.g. Kane"
                  onChange={(e) => {
                    setName(e.target.value);
                    if (isNew && !id) setErr("");
                  }}
                />
              </label>
              <label>
                Hero ID {isNew ? "(auto if blank)" : "(locked)"}
                <input
                  value={isNew ? id : initialHero.id}
                  disabled={!isNew}
                  placeholder={slugify(name) || "e.g. kane"}
                  onChange={(e) => setId(e.target.value)}
                />
              </label>
            </div>

            <div className="hr-ed-grid-2">
              <label>
                Title / Nickname
                <input value={title} placeholder="e.g. The Iron Warden" onChange={(e) => setTitle(e.target.value)} />
              </label>
              <label>
                Or paste image path / URL (optional)
                <input
                  value={image.startsWith("data:") ? "" : image}
                  placeholder={image.startsWith("data:") ? "Uploaded photo active" : "/images/heroes/kane.webp"}
                  onChange={(e) => {
                    setImage(e.target.value);
                    setPhotoInfo("");
                  }}
                />
              </label>
            </div>

            <div className="hr-ed-grid-3">
              <label>
                Season
                <input value={season} placeholder="S8" onChange={(e) => setSeason(e.target.value)} />
              </label>
              <label>
                Tier
                <select value={tier} onChange={(e) => setTier(e.target.value)}>
                  <option value="SSR">SSR</option>
                  <option value="VIP">VIP</option>
                  <option value="SR">SR</option>
                  <option value="R">R</option>
                  <option value="">None</option>
                </select>
              </label>
              <label>
                Troop Type
                <select value={troopType} onChange={(e) => setTroopType(e.target.value)}>
                  <option value="Shield">Shield</option>
                  <option value="Bomber">Bomber</option>
                  <option value="Shooter">Shooter</option>
                </select>
              </label>
            </div>

            <div className="hr-ed-grid-2">
              <label>
                Roles (comma-separated)
                <input
                  value={rolesText}
                  placeholder="Defense, Rally, Solo Attack"
                  onChange={(e) => setRolesText(e.target.value)}
                />
              </label>
              <label className="hr-ed-check">
                <input type="checkbox" checked={spin} onChange={(e) => setSpin(e.target.checked)} />
                <span>Reinforcement Spin Hero</span>
              </label>
            </div>

            <div className="hr-ed-sub">Max-Level Stats (optional)</div>
            <div className="hr-ed-grid-4">
              <label>
                Arrest ATK
                <input value={atk} inputMode="numeric" placeholder="13123" onChange={(e) => setAtk(e.target.value)} />
              </label>
              <label>
                Arrest DEF
                <input value={def} inputMode="numeric" placeholder="17098" onChange={(e) => setDef(e.target.value)} />
              </label>
              <label>
                Arrest HP
                <input value={hp} inputMode="numeric" placeholder="256623" onChange={(e) => setHp(e.target.value)} />
              </label>
              <label>
                War Troop %
                <input value={warPct} inputMode="decimal" placeholder="819.66" onChange={(e) => setWarPct(e.target.value)} />
              </label>
            </div>
          </div>
        )}

        {tab === "skills" && (
          <div className="hr-ed-form">
            <div className="hr-ed-sub-row">
              <span className="hr-ed-sub">War Skills (Troops · Rallies · PvP)</span>
              <button
                type="button"
                className="hr-act-btn on"
                onClick={() => setWarSkills((prev) => [...prev, emptySkill()])}
              >
                + Add War Skill
              </button>
            </div>
            {warSkills.map((sk, idx) => (
              <div key={`w-${idx}`} className="hr-ed-skill-card">
                <div className="hr-ed-grid-2">
                  <label>
                    Skill Name
                    <input
                      value={sk.name}
                      placeholder="Ironclad Defense"
                      onChange={(e) => updateSkill("war", idx, { name: e.target.value })}
                    />
                  </label>
                  <label>
                    Tag (optional)
                    <input
                      value={sk.tag || ""}
                      placeholder="Passive / Joiner"
                      onChange={(e) => updateSkill("war", idx, { tag: e.target.value || null })}
                    />
                  </label>
                </div>
                <label>
                  Effect
                  <textarea
                    rows={2}
                    value={sk.effect}
                    placeholder="Shieldbearer DEF +30%"
                    onChange={(e) => updateSkill("war", idx, { effect: e.target.value })}
                  />
                </label>
                <div style={{ display: "flex", justifyContent: "flex-end" }}>
                  <button type="button" className="hr-act-btn" onClick={() => removeSkill("war", idx)}>
                    × Remove
                  </button>
                </div>
              </div>
            ))}

            <div className="hr-ed-sub-row" style={{ marginTop: 10 }}>
              <span className="hr-ed-sub">Arrest Skills (Hero vs Hero)</span>
              <button
                type="button"
                className="hr-act-btn on"
                onClick={() => setArrestSkills((prev) => [...prev, emptySkill()])}
              >
                + Add Arrest Skill
              </button>
            </div>
            {!arrestSkills.length && (
              <p className="sk-eff" style={{ margin: 0 }}>No arrest skills yet — click + Add Arrest Skill above.</p>
            )}
            {arrestSkills.map((sk, idx) => (
              <div key={`a-${idx}`} className="hr-ed-skill-card">
                <div className="hr-ed-grid-2">
                  <label>
                    Skill Name
                    <input
                      value={sk.name}
                      placeholder="Territory Sweep"
                      onChange={(e) => updateSkill("arrest", idx, { name: e.target.value })}
                    />
                  </label>
                  <label>
                    Tag (optional)
                    <input
                      value={sk.tag || ""}
                      placeholder="Active / Ultimate"
                      onChange={(e) => updateSkill("arrest", idx, { tag: e.target.value || null })}
                    />
                  </label>
                </div>
                <label>
                  Effect
                  <textarea
                    rows={2}
                    value={sk.effect}
                    placeholder="Area hit for 380% ATK..."
                    onChange={(e) => updateSkill("arrest", idx, { effect: e.target.value })}
                  />
                </label>
                <div style={{ display: "flex", justifyContent: "flex-end" }}>
                  <button type="button" className="hr-act-btn" onClick={() => removeSkill("arrest", idx)}>
                    × Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === "equip" && (
          <div className="hr-ed-form">
            <div className="hr-ed-sub">Exclusive Equipment</div>
            <label>
              Equipment Name
              <input value={eqName} placeholder="e.g. Supreme Judgment" onChange={(e) => setEqName(e.target.value)} />
            </label>
            <div className="hr-ed-grid-2">
              <label>
                War Skill Name (optional)
                <input value={eqWarName} placeholder="Optional name" onChange={(e) => setEqWarName(e.target.value)} />
              </label>
              <label>
                Arrest Skill Name (optional)
                <input value={eqArrName} placeholder="Optional name" onChange={(e) => setEqArrName(e.target.value)} />
              </label>
            </div>
            <label>
              Exclusive Equipment — War Effect
              <textarea
                rows={2}
                value={eqWarEffect}
                placeholder="While defending, all troop DEF +16%"
                onChange={(e) => setEqWarEffect(e.target.value)}
              />
            </label>
            <label>
              Exclusive Equipment — Arrest Effect
              <textarea
                rows={2}
                value={eqArrEffect}
                placeholder="Kane takes 20% less damage and deals 15% more damage"
                onChange={(e) => setEqArrEffect(e.target.value)}
              />
            </label>

            <div className="hr-ed-sub" style={{ marginTop: 8 }}>Where & Best Way to Obtain</div>
            <label>
              Where to Obtain / Shard Sources (comma-separated)
              <input
                value={shardsText}
                placeholder="Lucky Wheel, Hero Shop, Season Events, VIP Chest"
                onChange={(e) => setShardsText(e.target.value)}
              />
            </label>
            <label>
              Best Way to Obtain (recommended path / F2P tip)
              <textarea
                rows={3}
                value={bestWay}
                placeholder="Save gems for the 120-spin milestone on Day 3. Don't spend outside event milestones..."
                onChange={(e) => setBestWay(e.target.value)}
              />
            </label>
            <label>
              Extra Strategy Note (optional)
              <textarea
                rows={2}
                value={note}
                placeholder="Pairs best with..."
                onChange={(e) => setNote(e.target.value)}
              />
            </label>
          </div>
        )}

        <div className="hr-ed-foot">
          <button type="button" className="cta gold" onClick={handleSubmit}>
            {isNew ? "Create Hero" : "Save Changes"}
          </button>
          {!isNew && isBuiltInOverridden && onResetHero && (
            <button type="button" className="hr-act-btn" onClick={() => onResetHero(initialHero.id)}>
              Restore Default
            </button>
          )}
          {!isNew && (
            <button
              type="button"
              className="hr-act-btn"
              style={{ color: "var(--bad)", borderColor: "rgba(255,107,107,.4)" }}
              onClick={() => onDelete(initialHero.id)}
            >
              Delete Hero
            </button>
          )}
          <button type="button" className="hr-act-btn" style={{ marginLeft: "auto" }} onClick={onClose}>
            Cancel
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
