import React from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeRaw from "rehype-raw";
import rehypeSanitize from "rehype-sanitize";

interface MarkdownRendererProps {
  content: string;
  className?: string;
}

const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({ content, className }) => {
  return (
    <div className={className || "markdown-body"}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeRaw, rehypeSanitize]}
        components={{
          h1: ({ children }) => <h1 className="text-2xl font-bold mb-4 text-slate-100 border-b border-slate-700 pb-2">{children}</h1>,
          h2: ({ children }) => <h2 className="text-xl font-semibold mb-3 text-slate-200 mt-6">{children}</h2>,
          h3: ({ children }) => <h3 className="text-lg font-medium mb-2 text-slate-300 mt-4">{children}</h3>,
          h4: ({ children }) => <h4 className="text-base font-medium mb-2 text-slate-400 mt-3">{children}</h4>,
          p: ({ children }) => <p className="mb-3 text-slate-300 leading-relaxed">{children}</p>,
          strong: ({ children }) => <strong className="font-semibold text-slate-100">{children}</strong>,
          em: ({ children }) => <em className="italic text-slate-300">{children}</em>,
          ul: ({ children }) => <ul className="list-disc list-inside mb-3 space-y-1 text-slate-300">{children}</ul>,
          ol: ({ children }) => <ol className="list-decimal list-inside mb-3 space-y-1 text-slate-300">{children}</ol>,
          li: ({ children }) => <li className="mb-1">{children}</li>,
          blockquote: ({ children }) => (
            <blockquote className="border-l-4 border-slate-600 pl-4 my-4 italic text-slate-400 bg-slate-800/50 py-2">
              {children}
            </blockquote>
          ),
          code: ({ children, className }) => {
            const isInline = !className;
            if (isInline) {
              return <code className="bg-slate-800 text-slate-100 px-1.5 py-0.5 rounded text-sm font-mono">{children}</code>;
            }
            return (
              <pre className="bg-slate-900 border border-slate-700 rounded-md p-4 overflow-x-auto mb-4">
                <code className={`text-slate-100 font-mono text-sm ${className}`}>{children}</code>
              </pre>
            );
          },
          table: ({ children }) => (
            <div className="overflow-x-auto mb-4">
              <table className="min-w-full border border-slate-700 rounded-md overflow-hidden">
                {children}
              </table>
            </div>
          ),
          thead: ({ children }) => <thead className="bg-slate-800">{children}</thead>,
          tbody: ({ children }) => <tbody className="bg-slate-900/50">{children}</tbody>,
          tr: ({ children }) => <tr className="border-b border-slate-700">{children}</tr>,
          th: ({ children }) => (
            <th className="px-4 py-2 text-left font-semibold text-slate-100 border-r border-slate-700 last:border-r-0">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="px-4 py-2 text-slate-300 border-r border-slate-700 last:border-r-0">
              {children}
            </td>
          ),
          a: ({ href, children }) => (
            <a 
              href={href} 
              target="_blank" 
              rel="noopener noreferrer"
              className="text-blue-400 hover:text-blue-300 underline transition-colors"
            >
              {children}
            </a>
          ),
          hr: () => <hr className="border-slate-700 my-6" />,
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
};

export default MarkdownRenderer;
