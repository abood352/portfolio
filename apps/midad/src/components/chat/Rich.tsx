import { useI18n } from '@pf/core/react/i18n';
import { memo, useMemo } from 'react';
import { parseBlocks, parseInline } from '../../api/blocks';
import { CopyButton } from './util';
import s from './chat.module.css';

function Inline({ text }: { text: string }) {
  return (
    <>
      {parseInline(text).map((p, i) =>
        p.type === 'bold' ? (
          <strong key={i}>{p.text}</strong>
        ) : p.type === 'italic' ? (
          <em key={i}>{p.text}</em>
        ) : p.type === 'code' ? (
          <code key={i} className={`${s.inlineCode} ltr`}>
            {p.text}
          </code>
        ) : (
          <span key={i}>{p.text}</span>
        ),
      )}
    </>
  );
}

/** Renders the generator's markdown as real elements (never HTML strings). `live` adds the writing caret to the last block. */
export const Rich = memo(function Rich({ md, live }: { md: string; live?: boolean }) {
  const { t } = useI18n();
  const blocks = useMemo(() => parseBlocks(md), [md]);
  return (
    <div className={`${s.rich} ${live ? s.live : ''}`}>
      {blocks.map((b, i) => {
        switch (b.type) {
          case 'heading': {
            const H = `h${b.level + 2}` as 'h3' | 'h4' | 'h5';
            return (
              <H key={i}>
                <Inline text={b.text} />
              </H>
            );
          }
          case 'p':
            return (
              <p key={i}>
                <Inline text={b.text} />
              </p>
            );
          case 'ul':
            return (
              <ul key={i}>
                {b.items.map((x, n) => (
                  <li key={n}>
                    <Inline text={x} />
                  </li>
                ))}
              </ul>
            );
          case 'ol':
            return (
              <ol key={i}>
                {b.items.map((x, n) => (
                  <li key={n}>
                    <Inline text={x} />
                  </li>
                ))}
              </ol>
            );
          case 'quote':
            return (
              <blockquote key={i}>
                <Inline text={b.text} />
              </blockquote>
            );
          case 'hr':
            return <hr key={i} />;
          case 'code':
            return (
              <figure key={i} className={s.codeBlock}>
                <figcaption>
                  <span className="ltr">{b.lang || 'code'}</span>
                  <CopyButton text={() => b.code} label={t('chat.codeCopy')} />
                </figcaption>
                <pre dir="ltr" tabIndex={0}>
                  <code>{b.code}</code>
                </pre>
              </figure>
            );
          case 'table':
            return (
              <div key={i} className={s.tableWrap} role="region" aria-label={t('chat.table')} tabIndex={0}>
                <table>
                  <thead>
                    <tr>
                      {b.head.map((h, n) => (
                        <th key={n} scope="col">
                          <Inline text={h} />
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {b.rows.map((r, n) => (
                      <tr key={n}>
                        {r.map((c, k) => (
                          <td key={k}>
                            <Inline text={c} />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
        }
      })}
    </div>
  );
});
