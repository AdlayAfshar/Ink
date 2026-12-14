import { Link, useParams } from "react-router";

export function GlossaryDetailPage() {
  const { id } = useParams();

  return (
    <>
      <p>
        <Link to="/glossary">Back to glossary</Link>
      </p>
      <h1>Glossary entry</h1>
      <p className="muted">Details for entry {id} will appear here.</p>
    </>
  );
}
