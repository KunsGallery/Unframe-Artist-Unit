import { notFound } from "next/navigation";
import { getServerLocale } from "../server-locale";
import { tx } from "../i18n-shared";
import { legalEffective, legalPublished, type LegalDocument } from "./legal-content";
import "./legal.css";

export function LegalPage({ document }: { document: LegalDocument }) {
  if (!legalPublished) notFound();
  const locale = getServerLocale();
  return <main className="legal-page page-wrap">
    <h1>{document.title}</h1>
    {locale === "en" && <p>{tx(locale, "This document is available in Korean, and the Korean text applies.", "")}</p>}
    <p>{document.intro}</p>
    {document.sections.map((section) => <section key={section.title}>
      <h2>{section.title}</h2>
      {section.body?.map((text) => <p key={text}>{text}</p>)}
      {section.list && <ul>{section.list.map((text) => <li key={text}>{text}</li>)}</ul>}
      {section.table && <div className="legal-table"><table><thead><tr>{section.table.head.map((cell) => <th scope="col" key={cell}>{cell}</th>)}</tr></thead><tbody>{section.table.rows.map((row) => <tr key={row[0]}>{row.map((cell) => <td key={cell}>{cell}</td>)}</tr>)}</tbody></table></div>}
    </section>)}
    <p>{tx(locale, "Effective", "시행일")}: {legalEffective}</p>
  </main>;
}
