import type { Database, ReadieSchema, ResearchRecord } from "@readie/storage";

export function newResearch(id: string): ResearchRecord {
  return {
    id, fileId: id, status: "To read", priority: "Normal", reviewDate: "",
    tags: [], resources: [], passages: [], connections: [], activity: [],
  };
}

export async function updateResearch(
  db: Database<ReadieSchema>,
  id: string,
  change: (row: ResearchRecord) => ResearchRecord,
  text: string,
  kind: "change" | "note" = "change",
): Promise<ResearchRecord[]> {
  return db.transaction("rw", ["fileInfo", "research"], async () => {
    const records = db.collection("research");
    if (!(await db.collection("fileInfo").get(id))) throw new Error("This document is no longer in your library.");
    const current = await records.get(id) ?? newResearch(id);
    const next = change(current);
    for (const target of next.resources.filter((resource) => !current.resources.includes(resource))) {
      if (!(await db.collection("fileInfo").get(target))) throw new Error("The linked document is no longer in your library.");
    }
    await records.put({
      ...next,
      activity: [{ id: crypto.randomUUID(), at: Date.now(), text, kind }, ...next.activity],
    });
    return records.list();
  });
}

export type PassageMark = ResearchRecord["passages"][number] &
  Pick<ResearchRecord["connections"][number], "color" | "dashed" | "marker">;

export function passageMarks(record: ResearchRecord | undefined): PassageMark[] {
  if (!record) return [];
  const byPassage = new Map(record.passages.map((passage) => [passage.id, passage]));
  return record.connections.flatMap((edge) => [edge.from, edge.to].flatMap((id) => {
    const passage = byPassage.get(id);
    return passage ? [{ ...passage, id: `${edge.id}:${id}`, color: edge.color, dashed: edge.dashed, marker: edge.marker }] : [];
  }));
}
