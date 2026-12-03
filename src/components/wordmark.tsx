import Image from "next/image";

type WordmarkProps = {
  className?: string;
  href?: string;
};

export function Wordmark({ className, href }: WordmarkProps) {
  const content = (
    <Image
      src="/brand/ai-creative.svg"
      width={194}
      height={33}
      alt="AI Creative — Software & Automation"
      unoptimized
    />
  );

  const sharedClassName = className ? `wordmark ${className}` : "wordmark";

  if (!href) {
    return (
      <div className={sharedClassName}>
        {content}
      </div>
    );
  }

  return (
    <a className={sharedClassName} href={href} aria-label="AI Creative by Noel Yaxley, home. Software & Automation.">
      {content}
    </a>
  );
}
