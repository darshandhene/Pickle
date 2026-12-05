import { Button, Chip } from './ui.jsx';
import Icon from './Icon.jsx';
import AvatarFace, { BG, EXTRA, EYES, HAIR, HAIR_COLOR, MOUTH, SHIRT, SKIN, randomAvatar } from './AvatarFace.jsx';

/** A row of round colour swatches (radio-style). */
function Swatches({ label, colors, value, onChange }) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-semibold text-ink/80">{label}</legend>
      <div className="flex flex-wrap gap-2.5" role="radiogroup" aria-label={label}>
        {colors.map((c, i) => (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={value === i}
            aria-label={`${label} ${i + 1}`}
            onClick={() => onChange(i)}
            className={`h-9 w-9 rounded-full transition-[box-shadow,transform] duration-150 ease-out active:scale-[0.92] ${
              value === i ? 'ring-2 ring-paper ring-offset-2 ring-offset-canvas' : 'ring-1 ring-white/15 hover:ring-white/40'
            }`}
            style={{ background: c }}
          />
        ))}
      </div>
    </fieldset>
  );
}

/** A row of word choices; each one shows a tiny preview of the face with that choice. */
function Choices({ label, names, part, avatar, onChange }) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-semibold text-ink/80">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {names.map((n, i) => (
          <Chip key={n} selected={avatar[part] === i} onClick={() => onChange(i)} className="inline-flex items-center gap-2 py-1 pl-1">
            <AvatarFace avatar={{ ...avatar, [part]: i }} className="h-7 w-7 rounded-full" />
            {n}
          </Chip>
        ))}
      </div>
    </fieldset>
  );
}

/** Build-your-own avatar: big preview, shuffle, and a control for each part. */
export default function AvatarMaker({ avatar, onChange, name, compact = false }) {
  const set = (part) => (v) => onChange({ ...avatar, [part]: v });
  const controls = (
    <div className="space-y-5">
      <Swatches label="Skin" colors={SKIN} value={avatar.skin} onChange={set('skin')} />
      <Choices label="Hair" names={HAIR} part="hair" avatar={avatar} onChange={set('hair')} />
      <Swatches label="Hair colour" colors={HAIR_COLOR} value={avatar.hairColor} onChange={set('hairColor')} />
      <Choices label="Eyes" names={EYES} part="eyes" avatar={avatar} onChange={set('eyes')} />
      <Choices label="Mouth" names={MOUTH} part="mouth" avatar={avatar} onChange={set('mouth')} />
      <Choices label="Extras" names={EXTRA} part="extra" avatar={avatar} onChange={set('extra')} />
      <Swatches label="Top" colors={SHIRT} value={avatar.shirt} onChange={set('shirt')} />
      <Swatches label="Background" colors={BG} value={avatar.bg} onChange={set('bg')} />
    </div>
  );
  // Compact: just the controls (the screen shows its own preview).
  if (compact) return controls;
  return (
    <div className="grid gap-6 sm:grid-cols-[auto_1fr]">
      <div className="flex flex-col items-center gap-3 sm:sticky sm:top-28 sm:self-start">
        <AvatarFace avatar={avatar} title={`${name}'s avatar`} className="h-36 w-36 rounded-full ring-2 ring-line" />
        <Button type="button" variant="secondary" size="sm" onClick={() => onChange(randomAvatar())}>
          <Icon name="shuffle" />
          Surprise me
        </Button>
      </div>
      {controls}
    </div>
  );
}
