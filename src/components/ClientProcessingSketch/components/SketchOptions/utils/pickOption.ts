import type {
  SelectConfig
} from "../components/ContentItems/constants/field-config";

type SetValue = ( path: string, value: unknown, options?: Record<string, unknown> ) => void;

/** Pick an option of a button row: the write its select would have made. */
export function pickOption(
  setValue: SetValue,
  path: string,
  field: Pick<SelectConfig, "asNumber">,
  option: SelectConfig[ "options" ][ number ]
): void {
  setValue(
    path,
    field.asNumber ? Number( option.value ) : option.value,
    {
      shouldDirty: true,
      shouldTouch: true,
      shouldValidate: true
    }
  );
}
