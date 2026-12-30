/** A speech bubble with lines of text, in the stroke style of `react-feather`, which has only an empty bubble. */
export function ExplainIcon({ size = 12, className }: { size?: number; className?: string }) {
    return (
        <svg
            aria-hidden
            className={className}
            width={size}
            height={size}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
        >
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
            <path d="M8 8h8M8 12h5" />
        </svg>
    );
}
