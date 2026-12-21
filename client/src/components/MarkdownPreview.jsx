import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import rehypeRaw from 'rehype-raw';
import rehypeHighlight from 'rehype-highlight';

export default function MarkdownPreview({ content }) {
  if (!content || !content.trim()) {
    return (
      <div className="flex h-full items-center justify-center p-8 text-center">
        <p className="font-mono text-xs text-zinc-600">
          Markdown preview will appear here (GFM, KaTeX math $...$, images, code blocks)
        </p>
      </div>
    );
  }

  return (
    <div className="md-prose h-full overflow-y-auto bg-[#050506] px-4 py-5 text-zinc-200 sm:px-8 sm:py-7">
      <div className="mx-auto max-w-3xl">
        <ReactMarkdown
          remarkPlugins={[remarkGfm, remarkMath]}
          rehypePlugins={[rehypeRaw, rehypeKatex, rehypeHighlight]}
          components={{
            img: ({ node, ...props }) => (
              <img
                {...props}
                loading="lazy"
                className="my-4 max-h-[520px] rounded-xl border border-white/10 bg-[#0B0B0E] object-contain"
              />
            ),
            a: ({ node, ...props }) => (
              <a
                {...props}
                target="_blank"
                rel="noopener noreferrer"
                className="text-saffron-400 underline decoration-saffron-500/40 underline-offset-4 transition hover:text-saffron-300"
              />
            ),
            table: ({ node, ...props }) => (
              <div className="my-5 overflow-x-auto rounded-xl border border-white/10">
                <table {...props} className="w-full border-collapse text-left text-sm" />
              </div>
            ),
          }}
        >
          {content}
        </ReactMarkdown>
      </div>
    </div>
  );
}
