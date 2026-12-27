import type { Field } from "../session/sections";

type Props = {
  fields: Field[];
  text: Record<string, string>;
  editable: (key: string) => boolean;
  onText: (key: string, value: string) => void;
};

export function Fields({ fields, text, editable, onText }: Props) {
  return fields.map(({ key, label }) => (
    <label key={key} className="field">
      {label}
      <textarea
        name={key}
        value={text[key] ?? ""}
        readOnly={!editable(key)}
        rows={fields.length === 1 ? 12 : 5}
        onChange={(e) => onText(key, e.target.value)}
      />
    </label>
  ));
}
