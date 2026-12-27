type Fields = Record<string, unknown>;

const isObject = (v: unknown): v is Fields => typeof v === "object" && v !== null && !Array.isArray(v);
const isText = (v: unknown) => typeof v === "string" && v.trim() !== "";
const isTextList = (v: unknown, min: number) => Array.isArray(v) && v.length >= min && v.every(isText);

export function checkQuestions(value: unknown, path: string, min: number): string[] {
  if (!Array.isArray(value) || value.length < min) return [path];
  return value.flatMap((q: unknown, i) => {
    if (!isObject(q)) return [`${path}[${i}]`];
    return [
      ...(isText(q.id) ? [] : [`${path}[${i}].id`]),
      ...(isText(q.text) ? [] : [`${path}[${i}].text`]),
      ...(isTextList(q.stresses, 0) ? [] : [`${path}[${i}].stresses`]),
    ];
  });
}

/** Paths of the fields that break the schema. Never includes their contents, which may be sealed. */
export function checkProblem(p: unknown): string[] {
  if (!isObject(p)) return ["(not an object)"];
  const reference = isObject(p.reference) ? p.reference : {};
  return [
    ...["id", "title", "prompt"].filter((key) => !isText(p[key])),
    ...(["easy", "medium", "hard"].includes(p.difficulty as string) ? [] : ["difficulty"]),
    ...(isTextList(p.scale, 0) ? [] : ["scale"]),
    ...(typeof p.usesDataFlow === "boolean" ? [] : ["usesDataFlow"]),
    ...checkQuestions(p.twists, "twists", 3),
    ...checkQuestions(p.deepDives, "deepDives", 3),
    ...(Array.isArray(p.deepDives) ? p.deepDives : []).flatMap((d: unknown, i) =>
      checkQuestions(isObject(d) ? d.followUps : undefined, `deepDives[${i}].followUps`, 1),
    ),
    ...checkQuestions(p.incidents, "incidents", 3),
    ...["mustCover", "strongSignals", "commonMistakes"]
      .filter((key) => !isTextList(reference[key], 1))
      .map((key) => `reference.${key}`),
  ];
}
