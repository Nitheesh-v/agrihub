import { Check, Clock3, Dot } from "lucide-react";
import { getRequestActivity } from "@/utils/requestActivity";
import "./requestActivity.css";

export default function RequestActivity({ request, now }) {
  return <details className="request-activity">
    <summary>View request activity <span>Hold &amp; test payment</span></summary>
    <ol>
      {getRequestActivity(request, now).map((event) => <li key={event.title}>
        <span className={`activity-icon activity-icon--${event.tone}`} aria-hidden="true">{event.tone === "done" ? <Check size={14} /> : event.tone === "active" ? <Clock3 size={14} /> : <Dot size={18} />}</span>
        <div><strong>{event.title}</strong><p>{event.detail}</p></div>
      </li>)}
    </ol>
    <p className="activity-disclaimer">These are request details, not delivery tracking or confirmation of a sale.</p>
  </details>;
}
