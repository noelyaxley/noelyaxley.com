type WordmarkProps = {
  className: string;
  href?: string;
};

export function Wordmark({ className, href }: WordmarkProps) {
  const content = (
    <>
      <span className="wordmark-title">AI CREATIVE</span>
      <span className="wordmark-signature">by Noel Yaxley</span>
    </>
  );

  const sharedClassName = `wordmark ${className}`;

  if (!href) {
    return (
      <div className={sharedClassName} aria-label="AI Creative by Noel Yaxley">
        {content}
      </div>
    );
  }

  return (
    <a className={sharedClassName} href={href} aria-label="AI Creative by Noel Yaxley, home">
      {content}
    </a>
  );
}
