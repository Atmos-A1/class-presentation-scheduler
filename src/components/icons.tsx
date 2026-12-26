import type { ReactElement, SVGProps } from "react";

export type IconProps = Omit<SVGProps<SVGSVGElement>, "children">;

function iconProps(props: IconProps): SVGProps<SVGSVGElement> {
  return {
    width: 20,
    height: 20,
    viewBox: "0 0 20 20",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.75,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": true,
    focusable: false,
    ...props,
    className: ["shrink-0", props.className ?? "h-5 w-5"].filter(Boolean).join(" "),
  };
}

export function ArrowRightIcon(props: IconProps): ReactElement {
  return (
    <svg {...iconProps(props)}>
      <path d="M4 10h12" />
      <path d="m11 5 5 5-5 5" />
    </svg>
  );
}

export function ArrowLeftIcon(props: IconProps): ReactElement {
  return (
    <svg {...iconProps(props)}>
      <path d="M16 10H4" />
      <path d="m9 5-5 5 5 5" />
    </svg>
  );
}

export function CheckIcon(props: IconProps): ReactElement {
  return (
    <svg {...iconProps(props)}>
      <path d="m4 10.5 4 4 8-9" />
    </svg>
  );
}

export function CloseIcon(props: IconProps): ReactElement {
  return (
    <svg {...iconProps(props)}>
      <path d="m5 5 10 10" />
      <path d="M15 5 5 15" />
    </svg>
  );
}

export function MoonIcon(props: IconProps): ReactElement {
  return (
    <svg {...iconProps(props)}>
      <path d="M16.2 11.8A6.6 6.6 0 0 1 8.2 3.8a6.6 6.6 0 1 0 8 8Z" />
    </svg>
  );
}

export function SunIcon(props: IconProps): ReactElement {
  return (
    <svg {...iconProps(props)}>
      <circle cx="10" cy="10" r="3.4" />
      <path d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M15.3 4.7l-1.4 1.4M6.1 13.9l-1.4 1.4" />
    </svg>
  );
}
