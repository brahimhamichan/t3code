import { useGT } from "gt-react";
import { SquareDashedMousePointerIcon } from "lucide-react";

import { Button } from "../ui/button";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";

/** Toggles element picking in a framed page, so the reader can cite an element. */
export function PickElementButton(props: {
  readonly active: boolean;
  readonly onActiveChange: (active: boolean) => void;
  readonly variant?: "glass" | "overlay";
}) {
  const gt = useGT();
  const label = props.active ? gt`Cancel element selection` : gt`Select an element to cite`;
  const overlay = props.variant === "overlay";
  return (
    <SharedTooltipTrigger
      render={
        <Button
          aria-label={label}
          aria-pressed={props.active}
          size={overlay ? "icon-sm" : "icon-xs"}
          variant={props.active ? "default" : overlay ? "overlay" : "glass"}
          onClick={() => props.onActiveChange(!props.active)}
        />
      }
      label={label}
      side={overlay ? "top" : "left"}
    >
      <SquareDashedMousePointerIcon className={overlay ? undefined : "size-3.5"} />
    </SharedTooltipTrigger>
  );
}
