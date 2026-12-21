import { javascript } from '@codemirror/lang-javascript';
import { python } from '@codemirror/lang-python';
import { html } from '@codemirror/lang-html';
import { css } from '@codemirror/lang-css';
import { json } from '@codemirror/lang-json';
import { markdown } from '@codemirror/lang-markdown';
import { cpp } from '@codemirror/lang-cpp';
import { rust } from '@codemirror/lang-rust';
import { java } from '@codemirror/lang-java';
import { sql } from '@codemirror/lang-sql';

export const LANGUAGES = [
  { id: 'javascript', label: 'JavaScript / JSX', ext: 'js', extension: () => javascript({ jsx: true }) },
  { id: 'typescript', label: 'TypeScript / TSX', ext: 'ts', extension: () => javascript({ jsx: true, typescript: true }) },
  { id: 'python', label: 'Python', ext: 'py', extension: () => python() },
  { id: 'html', label: 'HTML', ext: 'html', extension: () => html() },
  { id: 'css', label: 'CSS', ext: 'css', extension: () => css() },
  { id: 'json', label: 'JSON', ext: 'json', extension: () => json() },
  { id: 'markdown', label: 'Markdown', ext: 'md', extension: () => markdown() },
  { id: 'cpp', label: 'C / C++', ext: 'cpp', extension: () => cpp() },
  { id: 'rust', label: 'Rust', ext: 'rs', extension: () => rust() },
  { id: 'java', label: 'Java', ext: 'java', extension: () => java() },
  { id: 'sql', label: 'SQL', ext: 'sql', extension: () => sql() },
  { id: 'plaintext', label: 'Plain Text', ext: 'txt', extension: () => [] },
];

export function getLanguageConfig(langId) {
  return LANGUAGES.find((l) => l.id === langId) || LANGUAGES[0];
}
