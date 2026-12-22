"use client";

import { useState } from "react";
import type { QuestionRow, QuestionSummary } from "@/lib/question-history";
import { QuestionTracking } from "./question-tracking";
import { QuestionsEditor } from "./questions-editor";

type Engine = "chatgpt" | "gemini";
type Hit = { engine: Engine; hit: boolean; status: string; rank: number | null };

/** Questions tab: week-by-week results, with an edit mode for the question list. */
export function QuestionsTab(props: {
  businessId: string;
  rows: QuestionRow[];
  summary: QuestionSummary;
  editable: boolean;
  questions: { q: string; results: Hit[] }[];
  suggested: string[];
  isCustom: boolean;
  rescansLeft: number;
  engines: Engine[];
}) {
  const [editing, setEditing] = useState(false);
  if (editing) {
    return (
      <QuestionsEditor
        businessId={props.businessId}
        editable={props.editable}
        questions={props.questions}
        suggested={props.suggested}
        isCustom={props.isCustom}
        rescansLeft={props.rescansLeft}
        engines={props.engines}
        startEditing
        onCancel={() => setEditing(false)}
      />
    );
  }
  return (
    <QuestionTracking
      rows={props.rows}
      summary={props.summary}
      action={props.editable ? <button type="button" className="btn btn-sm" onClick={() => setEditing(true)}>Edit questions</button> : null}
    />
  );
}
