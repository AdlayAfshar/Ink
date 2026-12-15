import { NavLink } from "react-router";

// The "Words | Lists" tabs at the top of the Glossary pages.
export function GlossaryTabs() {
  const tabClass = ({ isActive }: { isActive: boolean }) =>
    `section-tab${isActive ? " active" : ""}`;

  return (
    <nav className="section-bar" aria-label="Glossary">
      <NavLink to="/glossary" end className={tabClass}>
        Words
      </NavLink>
      <NavLink to="/glossary/lists" className={tabClass}>
        Lists
      </NavLink>
    </nav>
  );
}
