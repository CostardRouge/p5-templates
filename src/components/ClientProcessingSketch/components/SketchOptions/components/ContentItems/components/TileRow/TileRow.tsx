import React from "react";
import { CONTROL_CARD_CLASS } from "../../constants/control-bar";
import type { SelectConfig } from "../../constants/field-config";
import { CardLabelHeader } from "../ControlChrome";
import TileGroup from "./TileGroup";
import TilePicture from "./TilePicture";

type TileRowProps = {
  config: SelectConfig;
  label?: string;
  value: unknown;
  isModified: boolean;
  onReset: (event: React.MouseEvent) => void;
  onPick: (option: SelectConfig["options"][number]) => void;
};

/**
 * A select whose options are shapes: each one drawn, its name under it, in the
 * chrome of the Vector 3D's views.
 */
export default function TileRow({ config, label, value, isModified, onReset, onPick }: TileRowProps) {
  const { options } = config;

  return (
    <div className={CONTROL_CARD_CLASS}>
      <CardLabelHeader label={label} isModified={isModified} onReset={onReset} holdResetPlace />
      <TileGroup
        label={config.label}
        current={options.findIndex((option) => String(option.value) === String(value ?? ""))}
        onPick={(index) => onPick(options[index])}
        tiles={options.map((option) => ({
          key: String(option.value),
          label: option.label,
          short: option.short ?? option.label,
          picture: option.picture && <TilePicture name={option.picture} />,
        }))}
      />
    </div>
  );
}
