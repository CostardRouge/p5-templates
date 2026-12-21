import {
  ChevronDown, CopyPlus, Crosshair, ListMinus, RotateCcw, Zap
} from "lucide-react";
import clsx from "clsx";
import {
  useCallback, useRef
} from "react";
import {
  get, useFormContext, useWatch
} from "react-hook-form";
import ConditionalGroup
  from "@/components/ClientProcessingSketch/components/SketchOptions/components/ContentItems/components/ConditionalGroup";
import ControlledColorInput
  from "@/components/ClientProcessingSketch/components/SketchOptions/components/ContentItems/components/ControlledColorInput/ControlledColorInput";
import ControlledJsonInput
  from "@/components/ClientProcessingSketch/components/SketchOptions/components/ContentItems/components/ControlledJsonInput";
import {
  ControlledAssetInput, ControlledAssetStackInput
} from "@/lib/assets";
import ControlledFormatSelect
  from "@/components/ClientProcessingSketch/components/SketchOptions/components/ContentItems/components/ControlledFormatSelect/ControlledFormatSelect";
import ControlledSourceSelect
  from "@/components/ClientProcessingSketch/components/SketchOptions/components/ContentItems/components/ControlledSourceSelect/ControlledSourceSelect";
import ControlledVector3DViewPicker
  from "@/components/ClientProcessingSketch/components/SketchOptions/components/ContentItems/components/ControlledVector3DViewPicker/ControlledVector3DViewPicker";
import ControlledKeySelect
  from "@/components/ClientProcessingSketch/components/SketchOptions/components/ContentItems/components/ControlledKeySelect/ControlledKeySelect";
import ControlledPalettePicker
  from "@/components/ClientProcessingSketch/components/SketchOptions/components/ContentItems/components/ControlledPalettePicker/ControlledPalettePicker";
import ControlledBackgroundInput
  from "@/components/ClientProcessingSketch/components/SketchOptions/components/ContentItems/components/ControlledBackgroundInput/ControlledBackgroundInput";
import ControlledEasingInput
  from "@/components/ClientProcessingSketch/components/SketchOptions/components/ContentItems/components/ControlledEasingInput/ControlledEasingInput";
import ControlledVector2DInput
  from "@/components/ClientProcessingSketch/components/SketchOptions/components/ContentItems/components/ControlledVector2DInput/ControlledVector2DInput";
import ControlledVector3DInput
  from "@/components/ClientProcessingSketch/components/SketchOptions/components/ContentItems/components/ControlledVector3DInput/ControlledVector3DInput";
import ControlledSliderInput
  from "@/components/ClientProcessingSketch/components/SketchOptions/components/ContentItems/components/ControlledSliderInput/ControlledSliderInput";
import ControlledWebcamDeviceSelect
  from "@/components/ClientProcessingSketch/components/SketchOptions/components/ContentItems/components/ControlledWebcamDeviceSelect";
import ControlledAudioInputDeviceSelect
  from "@/components/ClientProcessingSketch/components/SketchOptions/components/ContentItems/components/ControlledAudioInputDeviceSelect";
import ControlledMidiInputDeviceSelect
  from "@/components/ClientProcessingSketch/components/SketchOptions/components/ContentItems/components/ControlledMidiInputDeviceSelect";
import ControlledJoypadDeviceSelect
  from "@/components/ClientProcessingSketch/components/SketchOptions/components/ContentItems/components/ControlledJoypadDeviceSelect";
import ControlledSketchPicker
  from "@/components/ClientProcessingSketch/components/SketchOptions/components/ContentItems/components/SketchLayerPicker/ControlledSketchPicker";
import EmbeddedSketchFields
  from "@/components/ClientProcessingSketch/components/SketchOptions/components/ContentItems/components/SketchLayerPicker/EmbeddedSketchFields";
import CollapsibleItem from "@/components/CollapsibleItem";
import RandomizeSettingsButton from "@/components/RandomizeSettingsButton";
import RandomizeFieldButton from "@/components/RandomizeFieldButton";
import ApplyToAllSlidesButton from "@/components/ApplyToAllSlidesButton";
import FieldContextMenu, {
  useFieldContextMenu
} from "./FieldContextMenu";
import {
  applyToAllSlides, canApplyToAllSlides
} from "../utils/applyToAllSlides";
import {
  applyToAllHudLayers, canApplyToAllHudLayers
} from "../utils/applyToAllHudLayers";
import {
  addHudElementForControl, hudQuickAddKinds
} from "../utils/hudQuickAdd";
import {
  ITEM_META
} from "./ContentItems/components/AddItemControls/components/ItemPalette/constants/item-kinds";
import BindingAffordance
  from "./ContentItems/components/BindingAffordance/BindingAffordance";
import {
  bindingKindFor, getSketchScope
} from "./ContentItems/components/BindingAffordance/bindingUtils";
import {
  applyFieldEffect
} from "../utils/fieldEffects";
import {
  findFieldConfig
} from "../utils/findFieldConfig";
import useSketch
  from "@/components/ClientProcessingSketch/components/SketchProvider/hooks/useSketch";
import {
  usePadTrigger
} from "../hooks/usePadTrigger";
import {
  usePadLeds
} from "../hooks/usePadLeds";
import {
  useChannelLearn
} from "./ContentItems/components/BindingAffordance/useLiveChannels";
import useFieldBinding
  from "./ContentItems/components/BindingAffordance/useFieldBinding";
import LiveBindingValue
  from "./ContentItems/components/BindingAffordance/LiveBindingValue";
import {
  bindingValueVarName
} from "@/lib/channelBridge";
import {
  applyLearnedChannel, armLearnForField, canLearnBindingFor
} from "../utils/learnBindingForField";
import {
  interactionBindingsEnabled
} from "@/lib/interactionBindings";
import deepClone from "@/utils/deepClone";
import type {
  FieldConfig, FieldEffect
} from "./ContentItems/constants/field-config";
import {
  CONTROL_BAR_CLASS,
  CONTROL_BAR_INPUT_CLASS,
  CONTROL_CARD_CLASS,
  CONTROL_CARD_TEXTAREA_CLASS,
  CONTROL_CHEVRON_CLASS,
  CONTROL_RESET_BUTTON_CLASS
} from "./ContentItems/constants/control-bar";
import {
  BarLabelSegment, CardLabelHeader, ToggleSwitch
} from "./ContentItems/components/ControlChrome";
import ItemListRenderer from "./ItemListRenderer";
import BreakdownStepsList from "./ContentItems/components/BreakdownStepsList/BreakdownStepsList";
import useBreakdownExclusion from "../hooks/useBreakdownExclusion";
import {
  isFieldInactive, resolveRelativePath
} from "../utils/resolveRelativePath";
import {
  useCollapsibleContext
} from "../hooks/useCollapsibleStates";
import {
  getSharedCollapsibleKey
} from "../utils/getSharedCollapsibleKey";

// What the press does, in the button's own words when the label segment is
// hidden (an item-list row) — otherwise the verb, since the label already
// names the field.
function effectLabel( effect: FieldEffect ): string {
  switch ( effect?.kind ) {
    case "set":
      return "Set";
    case "toggle":
      return "Toggle";
    case "cycle":
      return "Next";
    case "randomize":
      return "Randomize";
    case "reset":
      return "Reset";
    default:
      return "Run";
  }
}

type FieldRendererProps = {
  fieldBasePath: string;
  fieldName: string;
  config: FieldConfig;
  hideLabel?: boolean;
  /** Nesting level of this field inside its panel section. Top-level groups
   *  (0) render as banded sub-sections with their own hairlines; deeper ones
   *  fall back to an indent guide so depth stays readable without stacking
   *  boxes inside boxes. */
  depth?: number;
  /** Horizontal padding a band applies to its own header and leaf children,
   *  so the band itself can stay full-bleed. */
  leafPaddingClassName?: string;
};

// What `errors` holds at a field's path is a FieldError, a nested
// FieldErrors (an object or array field whose children failed) or nothing,
// and react-hook-form's `get` says so since 7.91 by returning `unknown`. The
// message is read only where there is one, never assumed.
function errorMessageOf( error: unknown ): string | undefined {
  if ( typeof error !== "object" || error === null || !( "message" in error ) ) {
    return undefined;
  }

  const {
    message
  } = error;

  return message === undefined || message === null ? undefined : String( message );
}

export default function FieldRenderer( {
  fieldBasePath,
  fieldName,
  config,
  hideLabel = false,
  depth = 0,
  leafPaddingClassName = "px-3"
}: FieldRendererProps ) {
  const {
    register,
    setValue,
    getValues,
    formState: {
      errors,
      defaultValues
    },
    control
  } = useFormContext();

  const registeredName = fieldName
    ? `${ fieldBasePath }.${ fieldName }`
    : fieldBasePath;

  // A button's press is one write to the field its effect targets. The target
  // is sketch-relative, so the sketch scope of THIS field anchors it, and the
  // target's own config (for randomize / reset) comes from the form's root
  // configuration. Shared by the click and, later, by the pad that presses it.
  const [
    {
      sketchFormConfiguration
    }
  ] = useSketch();
  const runEffect = useCallback(
    ( effect: FieldEffect ) => {
      const scope = getSketchScope( registeredName );

      if ( !scope ) {
        return;
      }

      applyFieldEffect(
        effect,
        {
          getValues,
          setValue,
          getDefault: ( path ) => get(
            defaultValues,
            path
          )
        },
        scope,
        ( target ) => findFieldConfig(
          sketchFormConfiguration,
          target,
          ( path ) => getValues( `${ scope }.${ path }` )
        )
      );
    },
    [
      registeredName,
      getValues,
      setValue,
      defaultValues,
      sketchFormConfiguration
    ]
  );

  const error: unknown = get(
    errors,
    registeredName
  );
  const errorMessage = errorMessageOf( error );

  // Capture the value the field was loaded with once on mount via a ref. We
  // clone it so a later in-place mutation of the form value can't drift our
  // baseline. Using getValues() is more reliable than formState.defaultValues,
  // which can behave unexpectedly through RHF's proxy — and, crucially, is not
  // kept in sync for dynamically inserted slides (duplicate).
  const initialValueRef = useRef<unknown>( undefined );
  const isInitializedRef = useRef( false );

  // Watch current value for display (slider) and modified detection
  const currentValue = useWatch( {
    control,
    name: registeredName
  } );

  // `inactiveUnless`: another field overrides this one (a palette preset
  // replaces the custom colour stops). The hook is called unconditionally —
  // watching the field itself when there is no rule — to keep the hook count
  // stable.
  const inactivePath = config.inactiveUnless
    ? resolveRelativePath(
      registeredName,
      config.inactiveUnless.field
    )
    : null;
  const decidingValue = useWatch( {
    control,
    name: inactivePath ?? registeredName
  } );
  const inactive = inactivePath !== null && isFieldInactive(
    config.inactiveUnless,
    decidingValue
  );

  if ( !isInitializedRef.current ) {
    isInitializedRef.current = true;
    initialValueRef.current = deepClone( getValues( registeredName ) );
  }

  const isModified =
    JSON.stringify( currentValue ) !== JSON.stringify( initialValueRef.current );

  // The pads. A button names the one that presses it; a select laid out as
  // buttons names the FIRST of a run, option i on pad first+i. The press
  // reaches the same handler as a click, and the pads show which option is
  // held (`usePadLeds`). Both hooks stand down when no pad is declared, and
  // the whole thing is behind the interaction-bindings flag like the pastille.
  const padOptions = config.component === "select" && config.display === "buttons"
    ? config.options
    : null;
  const padControl =
    interactionBindingsEnabled() &&
    typeof config.binding?.control === "string" &&
    ( config.component === "button" || padOptions !== null )
      ? config.binding.control
      : undefined;
  const padCount = padOptions ? padOptions.length : 1;
  const selectOption = useCallback(
    ( option: { value: string | number } ) => {
      setValue(
        registeredName,
        config.component === "select" && config.asNumber
          ? Number( option.value )
          : option.value,
        {
          shouldDirty: true,
          shouldTouch: true,
          shouldValidate: true
        }
      );
    },
    [
      registeredName,
      setValue,
      config
    ]
  );

  usePadTrigger(
    padControl,
    padCount,
    useCallback(
      ( index: number ) => {
        if ( config.component === "button" ) {
          runEffect( config.effect );
        } else if ( padOptions && padOptions[ index ] ) {
          selectOption( padOptions[ index ] );
        }
      },
      [
        config,
        padOptions,
        runEffect,
        selectOption
      ]
    )
  );
  usePadLeds(
    registeredName,
    padControl,
    padCount,
    padOptions
      ? padOptions.findIndex( ( option ) => String( option.value ) === String( currentValue ?? "" ) )
      : -1,
    config.binding?.led
  );

  // Reset restores the value the field was loaded with — exactly what
  // `isModified` compares against — so the reset indicator reliably clears.
  // We deliberately avoid resetField(), which resets to RHF's defaultValues:
  // those have no entry for a freshly duplicated slide, so resetField would
  // wipe the field to undefined and leave the reset icon stuck on.
  const handleReset = ( e: React.MouseEvent ) => {
    e.preventDefault();
    e.stopPropagation();
    setValue(
      registeredName,
      deepClone( initialValueRef.current ),
      {
        shouldDirty: true,
        shouldTouch: true,
        shouldValidate: true
      }
    );
  };

  // Right-click a field (or block) to apply its value to every other slide.
  // Only active in a multi-slide context, and never over editable inputs — so
  // the native menu (copy/paste/spellcheck) is preserved and no permanent icon
  // is added to each row.
  const contextMenu = useFieldContextMenu();

  // Learn a control without opening the modulation popover: arm from the
  // context menu, move a knob, the field is pointed at it. The mechanism is the
  // popover's own — `useChannelLearn` diffs the channel snapshot frame to
  // frame — so a fader, an audio band or a hand gesture learn just as well.
  const canLearn = canLearnBindingFor(
    registeredName,
    config
  );

  const learn = useChannelLearn( useCallback(
    ( channelId: string ) => {
      void applyLearnedChannel(
        getValues,
        setValue,
        registeredName,
        config,
        channelId
      );
    },
    [
      getValues,
      setValue,
      registeredName,
      config
    ]
  ) );

  // Whether an interaction binding drives this field right now, and over what
  // — the outline its own control draws (live fill, range, option lane). The
  // pastille beside it edits the same array.
  const fieldBinding = useFieldBinding( bindingKindFor( config.component ) !== null ? registeredName : null );
  const driven = fieldBinding?.live ? fieldBinding : null;

  const canApply = canApplyToAllSlides(
    getValues,
    registeredName
  );

  // HUD layers additionally offer "apply to all HUD layers" on their style
  // fields, so the split of the shared HUD style stays one right-click away.
  const canApplyHud = canApplyToAllHudLayers(
    getValues,
    registeredName
  );

  // Sketch parameter controls offer "add a HUD element for this control" —
  // the new layer arrives with its source already bound to this key-path.
  const quickAddKinds = hudQuickAddKinds(
    registeredName,
    config
  );

  // While a breakdown plays, a sketch control can be left out of it from here,
  // where its value is, rather than found again in the breakdown's own list.
  const exclusion = useBreakdownExclusion(
    registeredName,
    currentValue,
    config.label
  );

  const leftOutIcon = (
    <ListMinus
      aria-label="Left out of the breakdown"
      className="h-2.5 w-2.5 text-label"
    />
  );

  // Whether this field should host a context-menu affordance: at least one
  // entry applies, and not over an editable input (whose native menu and
  // pointer behaviour we leave alone).
  const canContextApply = ( target: EventTarget | null ): boolean => {
    if ( !canApply && !canApplyHud && !canLearn && !exclusion && quickAddKinds.length === 0 ) {
      return false;
    }

    const element = target as HTMLElement | null;

    return !element?.closest( "input, textarea, [contenteditable=\"true\"]" );
  };

  const handleFieldContextMenu = ( event: React.MouseEvent ) => {
    if ( !canContextApply( event.target ) ) {
      return;
    }

    contextMenu.open( event );
  };

  // Swallow the secondary-button press before it reaches the underlying control.
  // Custom controls (e.g. the slider's pointer-driven drag) don't filter the
  // mouse button, so a right-click would otherwise change the value on
  // pointerdown — before the context menu even opens. Capturing here stops the
  // synthetic event from reaching the child handlers.
  const handleSecondaryButtonCapture = ( event: React.PointerEvent | React.MouseEvent ) => {
    if ( event.button !== 2 || !canContextApply( event.target ) ) {
      return;
    }

    event.stopPropagation();
  };

  const handleApplyToAllSlides = () => {
    applyToAllSlides(
      getValues,
      setValue,
      registeredName
    );
  };

  const {
    getExpanded, setExpanded
  } = useCollapsibleContext();

  const renderInput = () => {
    // Inline label shared by all one-line bar controls (label inside the bar
    // instead of an outer label row).
    const inlineLabel = !hideLabel ? config.label : undefined;

    switch ( config.component ) {
      case "checkbox":
        // Toggle switch: the visually-hidden checkbox keeps the RHF register
        // semantics, the two sibling spans render the track and the knob.
        return (
          <ToggleSwitch
            inputProps={ {
              id: registeredName,
              "aria-invalid": !!error,
              ...register( registeredName )
            } }
            live={ driven ? {
              varName: bindingValueVarName( driven.target ),
              base: !!currentValue
            } : null }
          />
        );

      case "button":
        // A push button in the bar chrome: no value, no register, no reset —
        // the whole field is the press. The label segment names it like any
        // other bar; the button fills the rest so the target is finger-sized.
        return (
          <div className={ CONTROL_BAR_CLASS }>
            <BarLabelSegment label={ inlineLabel } />
            <button
              type="button"
              id={ registeredName }
              onClick={ ( event ) => {
                event.stopPropagation();
                runEffect( config.effect );
              } }
              className={ clsx(
                "flex h-full min-w-0 flex-1 items-center justify-center gap-1.5 px-2.5 text-base md:text-xs transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-focus",
                config.variant === "danger"
                  ? "text-red-500 hover:bg-red-500/10"
                  : "text-foreground/80 hover:bg-hover hover:text-foreground"
              ) }
            >
              <Zap className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">
                { hideLabel && config.label ? config.label : effectLabel( config.effect ) }
              </span>
            </button>
          </div>
        );

      case "number":
        return (
          <div className={ clsx(
            CONTROL_BAR_CLASS,
            "focus-within:ring-1 focus-within:ring-focus",
            driven && "binding-live-ring"
          ) }>
            <BarLabelSegment
              label={ inlineLabel }
              isModified={ isModified }
              onReset={ handleReset }
            />
            <input
              type="number"
              id={ registeredName }
              placeholder={ config.placeholder }
              aria-invalid={ !!error }
              { ...register(
                registeredName,
                {
                  valueAsNumber: true
                }
              ) }
              step={ config.step }
              min={ config.min }
              max={ config.max }
              className={ `${ CONTROL_BAR_INPUT_CLASS } text-right font-mono tabular-nums` }
            />
          </div>
        );

      case "slider":
        // Full-bar slider with the label rendered inside the control, so it
        // doesn't need the outer label row (skipped in the wrapper below).
        return (
          <ControlledSliderInput
            name={ registeredName }
            label={ config.label ?? fieldName }
            min={ config.min }
            max={ config.max }
            step={ config.step }
            isModified={ isModified }
            onReset={ handleReset }
            live={ driven ? {
              target: driven.target,
              range: driven.range
            } : null }
          />
        );

      case "textarea":
        return (
          <div className={ CONTROL_CARD_CLASS }>
            <CardLabelHeader
              label={ inlineLabel }
              isModified={ isModified }
              onReset={ handleReset }
            />
            <textarea
              rows={ 4 }
              id={ registeredName }
              placeholder={ config.placeholder }
              aria-invalid={ !!error }
              { ...register( registeredName ) }
              className={ CONTROL_CARD_TEXTAREA_CLASS }
            />
          </div>
        );

      case "select": {
        // Segmented one-liner sharing the slider bar chrome: label segment on
        // the left, current value + chevron on the right. The invisible
        // native <select> covers the whole bar so any tap opens the platform
        // picker.
        const selectedOption = config.options.find( ( option ) => String( option.value ) === String( currentValue ?? "" ) );
        const selectedLabel =
          selectedOption?.label ?? ( config.noneLabel || "--" );
        // Driven: the bar names the option the sketch is on right now, and a
        // lane along its bottom edge has one segment per option the binding
        // cycles through — how many it will switch between, and which is lit.
        const cycle = driven?.values?.length ? driven.values : null;
        const cycleLabels = cycle?.map( ( value ) => config.options.find( ( option ) => String( option.value ) === String( value ) )?.label ?? String( value ) );
        const baseIndex = cycle
          ? cycle.findIndex( ( value ) => String( value ) === String( currentValue ?? "" ) )
          : -1;
        const indexVar = driven
          ? `var(${ bindingValueVarName( driven.target ) }, ${ baseIndex >= 0 ? baseIndex : -9 })`
          : "";

        // A row of buttons instead of a picker: every option visible, the
        // current one pressed. The bar loses its fixed height so the row can
        // wrap on a phone — eight options do not fit one line at 400px.
        if ( config.display === "buttons" ) {
          return (
            <div
              className={ `${ CONTROL_BAR_CLASS } h-auto md:h-auto min-h-10 md:min-h-7` }
              role="group"
              aria-label={ config.label ?? registeredName }
            >
              <BarLabelSegment
                label={ inlineLabel }
                isModified={ isModified }
                onReset={ handleReset }
              />
              <div className="flex min-w-0 flex-1 flex-wrap">
                {config.options.map( ( option ) => {
                  const pressed = String( option.value ) === String( currentValue ?? "" );

                  return (
                    <button
                      key={ option.value }
                      type="button"
                      aria-pressed={ pressed }
                      onClick={ ( event ) => {
                        event.stopPropagation();
                        selectOption( option );
                      } }
                      className={ clsx(
                        "h-10 md:h-7 min-w-0 flex-1 truncate px-2 text-base md:text-xs transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-focus",
                        pressed
                          ? "bg-foreground/10 font-medium text-foreground"
                          : "text-label hover:bg-hover hover:text-foreground"
                      ) }
                    >
                      {option.label}
                    </button>
                  );
                } )}
              </div>
            </div>
          );
        }

        return (
          <div className={ clsx(
            CONTROL_BAR_CLASS,
            cycle && "binding-live-ring"
          ) }>
            <BarLabelSegment
              label={ inlineLabel }
              isModified={ isModified }
              onReset={ handleReset }
            />

            <span className="pointer-events-none relative flex min-w-0 flex-1 items-center justify-between gap-1 self-stretch px-2.5">
              {cycle && driven && cycleLabels ? (
                <span className="flex min-w-0 items-center gap-1">
                  <LiveBindingValue
                    target={ driven.target }
                    fallback={ selectedLabel }
                    labels={ cycleLabels }
                    className="truncate text-foreground"
                  />
                  <span className="shrink-0 truncate text-label">· {selectedLabel}</span>
                </span>
              ) : (
                <span className="truncate">{selectedLabel}</span>
              )}
              <ChevronDown className={ CONTROL_CHEVRON_CLASS } />

              {cycle && cycle.length > 0 && (
                <span
                  aria-hidden
                  className="absolute inset-x-2.5 bottom-0.5 grid h-[3px] gap-0.5"
                  style={ {
                    gridTemplateColumns: `repeat(${ cycle.length }, minmax(0, 1fr))`
                  } }
                >
                  {cycle.map( (
                    value, index
                  ) => (
                    <span
                      key={ `${ String( value ) }-${ index }` }
                      className="relative overflow-hidden rounded-full bg-foreground/15"
                    >
                      {/* Lit only at the published index: 1 - |index - i|,
                          floored at 0 — CSS has max() everywhere, abs() not. */}
                      <span
                        className="binding-iridescent absolute inset-0"
                        style={ {
                          opacity: `max(0, 1 - max(${ indexVar } - ${ index }, ${ index } - ${ indexVar }))`
                        } }
                      />
                    </span>
                  ) )}
                </span>
              )}
            </span>

            <select
              id={ registeredName }
              aria-label={ config.label ?? registeredName }
              aria-invalid={ !!error }
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              { ...register(
                registeredName,
                {
                  setValueAs: config.asNumber
                    ? ( value: unknown ) =>
                      value === "" || value == null ? undefined : Number( value )
                    : undefined
                }
              ) }
            >
              {config.noneLabel ? (
                <option value="">{config.noneLabel || "--"}</option>
              ) : null}

              {config.options.map( ( option ) => (
                <option key={ option.value } value={ option.value }>
                  {option.label}
                </option>
              ) )}
            </select>
          </div>
        );
      }

      case "multi-select": {
        const selected: string[] = Array.isArray( currentValue )
          ? ( currentValue as string[] )
          : [];

        return (
          <div className={ CONTROL_CARD_CLASS }>
            <CardLabelHeader
              label={ inlineLabel }
              isModified={ isModified }
              onReset={ handleReset }
            />
            <div className="flex flex-col divide-y divide-theme/60">
              {config.options.map( ( option ) => {
                const value = String( option.value );
                const checked = selected.includes( value );

                return (
                  <label
                    key={ value }
                    className="flex min-h-10 md:min-h-0 cursor-pointer items-center justify-between gap-2 px-2.5 py-1.5 md:py-1 select-none transition-colors hover:bg-hover/50"
                  >
                    <span className="min-w-0 truncate">{option.label}</span>
                    <input
                      type="checkbox"
                      checked={ checked }
                      onChange={ ( e ) => {
                        const next = e.target.checked
                          ? [
                            ...selected,
                            value
                          ]
                          : selected.filter( ( v ) => v !== value );

                        setValue(
                          registeredName,
                          next,
                          {
                            shouldDirty: true
                          }
                        );
                      } }
                      className="block h-4 w-4 md:h-3.5 md:w-3.5 shrink-0 accent-foreground"
                    />
                  </label>
                );
              } )}
            </div>
          </div>
        );
      }

      case "format":
        return (
          <ControlledFormatSelect
            id={ registeredName }
            label={ inlineLabel }
            options={ config.options }
            sizeFieldPrefix={ fieldBasePath ? `${ fieldBasePath }.` : "" }
          />
        );

      case "nested-object": {
        const collapsibleKey = `nested-${ getSharedCollapsibleKey( registeredName ) }`;
        const expanded = getExpanded(
          collapsibleKey,
          config.initialExpanded ?? false
        );

        // Depth 0 — a group directly under a panel section — reads as a
        // sub-band: full-bleed hairline above it, no box. Deeper groups keep
        // a left indent guide instead, so nesting is legible without a stack
        // of nested borders.
        const isBand = depth === 0;
        const groupActions = (
          <div
            className="flex items-center gap-0.5"
            onClick={ ( e ) => e.stopPropagation() }
          >
            {exclusion?.isLeftOut && (
              <span title="Left out of the breakdown" className="mr-1">
                {leftOutIcon}
              </span>
            )}
            {isModified && (
              <button
                type="button"
                onClick={ handleReset }
                tabIndex={ -1 }
                title="Reset to saved value"
                className="p-2 md:p-1 text-label hover:text-foreground hover:bg-hover rounded-md transition-colors"
              >
                <RotateCcw className="w-4 h-4 md:w-3 md:h-3" />
              </button>
            )}
            <RandomizeSettingsButton
              config={ config.fields }
              basePath={ registeredName }
              className="text-label hover:text-foreground p-2 md:p-1 hover:bg-hover rounded-md transition-colors"
            />
            <ApplyToAllSlidesButton
              basePath={ registeredName }
              className="text-label hover:text-foreground p-2 md:p-1 hover:bg-hover rounded-md transition-colors"
            />
          </div>
        );

        return (
          <CollapsibleItem
            expanded={ expanded }
            onToggle={ ( isExpanded ) => setExpanded(
              collapsibleKey,
              isExpanded
            ) }
            header={ ( expanded ) => (
              <div
                className={ clsx(
                  "cursor-pointer select-none flex items-center justify-between w-full gap-2 min-h-10 md:min-h-0",
                  isBand
                    ? clsx(
                      "py-2 md:py-1.5",
                      leafPaddingClassName
                    )
                    : "py-1.5 md:py-1 text-label"
                ) }
                title="Click to expand/collapse"
              >
                <div className="flex min-w-0 items-center gap-1.5">
                  <ChevronDown
                    className={ clsx( "w-4 h-4 md:w-3 md:h-3 shrink-0 text-label transition-transform" ) }
                    style={ {
                      transform: expanded ? "rotate(0deg)" : "rotate(-90deg)"
                    } }
                  />
                  <span
                    className={ clsx(
                      "truncate",
                      isBand && "text-xs",
                      isModified ? "font-medium text-foreground" : "text-label"
                    ) }
                  >
                    {config.label}
                  </span>
                </div>
                {groupActions}
              </div>
            ) }
          >
            <div
              className={ clsx(
                "flex flex-col gap-1.5",
                isBand
                  ? clsx(
                    "pb-2 pt-0.5",
                    leafPaddingClassName
                  )
                  : "ml-1.5 border-l border-theme pl-2.5 pb-1"
              ) }
            >
              {Object.entries( config.fields ).map( ( [
                subFieldName,
                subConfig
              ] ) => (
                <FieldRenderer
                  key={ subFieldName }
                  fieldBasePath={ registeredName }
                  fieldName={ subFieldName }
                  config={ subConfig }
                  depth={ depth + 1 }
                />
              ) )}
            </div>
          </CollapsibleItem>
        );
      }

      case "conditional-group": {
        return (
          <ConditionalGroup
            basePath={ registeredName }
            config={ config }
          />
        );
      }

      case "color":
        return (
          <ControlledColorInput
            name={ registeredName }
            label={ config.label ?? fieldName }
            isModified={ isModified }
            onReset={ handleReset }
            live={ driven ? {
              target: driven.target,
              ramp: driven.ramp
            } : null }
          />
        );

      case "background":
        return (
          <ControlledBackgroundInput
            name={ registeredName }
            config={ config }
            label={ inlineLabel }
            isModified={ isModified }
            onReset={ handleReset }
            renderField={ (
              subFieldName, subConfig
            ) => (
              <FieldRenderer
                key={ subFieldName || "colour" }
                fieldBasePath={ registeredName }
                fieldName={ subFieldName }
                config={ subConfig }
                depth={ depth + 1 }
              />
            ) }
          />
        );

      case "image":
        return <ControlledAssetInput name={ registeredName } kind="images" />;

      case "images-stack":
        return <ControlledAssetStackInput name={ registeredName } kind="images" />;

      case "asset":
        return <ControlledAssetInput name={ registeredName } kind={ config.kind } />;

      case "webcam-device-select":
        return (
          <ControlledWebcamDeviceSelect
            name={ registeredName }
            label={ inlineLabel }
            isModified={ isModified }
            onReset={ handleReset }
          />
        );

      case "audio-input-device-select":
        return (
          <ControlledAudioInputDeviceSelect
            name={ registeredName }
            label={ inlineLabel }
            isModified={ isModified }
            onReset={ handleReset }
          />
        );

      case "midi-input-device-select":
        return (
          <ControlledMidiInputDeviceSelect
            name={ registeredName }
            label={ inlineLabel }
            isModified={ isModified }
            onReset={ handleReset }
          />
        );

      case "joypad-device-select":
        return (
          <ControlledJoypadDeviceSelect
            name={ registeredName }
            label={ inlineLabel }
            isModified={ isModified }
            onReset={ handleReset }
          />
        );

      case "asset-stack":
        return <ControlledAssetStackInput name={ registeredName } kind={ config.kind } />;

      case "hidden":
        return <input type="hidden" { ...register( registeredName ) } />;

      // The layer's own `sketch` field. It takes the item path as well as the
      // field path, because picking a sketch also has to reset the sibling
      // `settings` to that sketch's defaults — see ControlledSketchPicker.
      case "sketch-picker":
        return (
          <ControlledSketchPicker
            name={ registeredName }
            itemPath={ fieldBasePath }
            label={ inlineLabel }
          />
        );

      // The embedded sketch's own form, for the `settings` beside a
      // `sketch-picker` (a sequence's sketch scene declares it; the sketch
      // layer renders it by name in GenericItemForm).
      case "sketch-settings":
        return <EmbeddedSketchFields itemPath={ fieldBasePath } />;

      case "json":
        return (
          <ControlledJsonInput
            config={ config }
            name={ registeredName }
            label={ inlineLabel }
            isModified={ isModified }
            onReset={ handleReset }
            textareaClassName={ `${ CONTROL_CARD_TEXTAREA_CLASS } font-mono` }
          />
        );

      case "item-list":
        return (
          <ItemListRenderer
            name={ registeredName }
            config={ config }
            depth={ depth }
            leafPaddingClassName={ leafPaddingClassName }
          />
        );

      case "palette-picker":
        return (
          <ControlledPalettePicker
            name={ registeredName }
            config={ config }
            label={ inlineLabel }
            isModified={ isModified }
            onReset={ handleReset }
            live={ driven?.values?.length ? {
              target: driven.target,
              values: driven.values
            } : null }
          />
        );

      case "easing":
        return (
          <ControlledEasingInput
            name={ registeredName }
            label={ config.label ?? fieldName }
            isModified={ isModified }
            onReset={ handleReset }
          />
        );

      case "vector2d":
        return (
          <ControlledVector2DInput
            name={ registeredName }
            config={ config }
            live={ driven ? {
              target: driven.target,
              area: driven.area
            } : null }
          />
        );

      case "vector3d":
        return (
          <ControlledVector3DInput
            name={ registeredName }
            config={ config }
            live={ driven ? {
              target: driven.target,
              area: driven.area
            } : null }
          />
        );

      case "source-select":
        return (
          <ControlledSourceSelect
            name={ registeredName }
            label={ inlineLabel }
            kind={ config.kind }
            isModified={ isModified }
            onReset={ handleReset }
          />
        );

      case "vector3d-view":
        return (
          <ControlledVector3DViewPicker
            name={ registeredName }
            itemPath={ fieldBasePath }
            label={ inlineLabel }
            isModified={ isModified }
            onReset={ handleReset }
          />
        );

      case "breakdown-steps":
        return (
          <BreakdownStepsList
            name={ registeredName }
            label={ inlineLabel }
          />
        );

      case "key-select":
        return (
          <ControlledKeySelect
            name={ registeredName }
            label={ inlineLabel }
            placeholder={ config.placeholder }
            isModified={ isModified }
            onReset={ handleReset }
          />
        );

      default:
        return (
          <div className={ `${ CONTROL_BAR_CLASS } focus-within:ring-1 focus-within:ring-focus` }>
            <BarLabelSegment
              label={ inlineLabel }
              isModified={ isModified }
              onReset={ handleReset }
            />
            <input
              type="text"
              id={ registeredName }
              placeholder={ config.placeholder }
              aria-invalid={ !!error }
              { ...register( registeredName ) }
              className={ CONTROL_BAR_INPUT_CLASS }
            />
          </div>
        );
    }
  };

  // Interactive-binding affordance. `bindingKindFor` is the single list of what
  // can be modulated (slider / number, the 2D pad, checkbox, select and the
  // palette picker, colour —
  // see bindingUtils); the affordance hides itself for non-sketch fields.
  // Gated by the interaction-bindings plugin so a field doesn't even mount the
  // affordance (and its per-field useWatch) when the feature is off.
  const bindable =
    bindingKindFor( config.component ) !== null && interactionBindingsEnabled();
  // One-line bar controls take the pastille beside the bar; the checkbox row
  // and the vector pads place it themselves, below.
  const isVectorPad =
    config.component === "vector2d" || config.component === "vector3d";
  const inlineBinding =
    bindable &&
    !isVectorPad &&
    config.component !== "checkbox";
  const bindingAffordance = bindable ? (
    <BindingAffordance
      fieldPath={ registeredName }
      component={ config.component }
      config={ config }
      matchBar={ inlineBinding }
    />
  ) : null;

  // Checkbox: label and switch share a single row — denser, and the whole
  // row is a finger-sized tap target. The reset button lives outside the
  // <label> elements so its clicks never race the label→checkbox activation.
  // Greyed and inert while overridden, binding button and context menu
  // included — a binding on an overridden value would play to nothing — with
  // the reason above it, outside the inert part so it stays readable.
  const withInactive = ( node: React.ReactNode ) => ( inactive ? (
    <div className="flex flex-col gap-1">
      {config.inactiveUnless?.note && (
        <p className="text-[11px] leading-4 text-label">{config.inactiveUnless.note}</p>
      )}
      <div
        inert
        aria-disabled
        className="opacity-40 grayscale"
      >
        {node}
      </div>
    </div>
  ) : node );

  const withContextMenu = ( node: React.ReactNode ) => ( <div
    className={ clsx(
      "relative text-sm md:text-xs",
      learn.armed && "rounded-md outline-solid outline-1 outline-focus outline-offset-2"
    ) }
    onPointerDownCapture={ handleSecondaryButtonCapture }
    onMouseDownCapture={ handleSecondaryButtonCapture }
    onContextMenu={ handleFieldContextMenu }
  >
    {/*
        The context menu closes on click, so the field itself has to say it is
        listening — a control that does nothing otherwise reads as a fault. It
        also reports when no frames are arriving, which is the one case where
        moving a knob genuinely cannot be seen: a paused sketch publishes no
        snapshot to diff against.
      */}
    {learn.armed && (
      <button
        type="button"
        onClick={ learn.disarm }
        className="mb-1 flex w-full items-center gap-1.5 text-left text-focus"
      >
        <Crosshair className="h-3 w-3 shrink-0" />
        <span>
          { learn.seenSignal
            ? "Move a control to assign it"
            : "Waiting for frames — is the sketch paused?" }
        </span>
      </button>
    )}
    {contextMenu.position && (
      <FieldContextMenu
        position={ contextMenu.position }
        onClose={ contextMenu.close }
        items={ [
          ...( canApply
            ? [
              {
                label: config.label
                  ? `Apply "${ config.label }" to all slides`
                  : "Apply to all slides",
                icon: CopyPlus,
                onClick: handleApplyToAllSlides
              }
            ]
            : [] ),
          ...( canApplyHud
            ? [
              {
                label: config.label
                  ? `Apply "${ config.label }" to all HUD layers`
                  : "Apply to all HUD layers",
                icon: CopyPlus,
                onClick: () => applyToAllHudLayers(
                  getValues,
                  setValue,
                  registeredName
                )
              }
            ]
            : [] ),
          {
            separator: true
          } as const,
          ...( exclusion?.menuItems() ?? [] ),
          // Four groups — propagate this value, leave it out of the breakdown,
          // modulate this field, visualise it. The separators are written
          // unconditionally; the menu drops the ones a missing group would
          // leave dangling.
          {
            separator: true
          } as const,
          ...( canLearn
            ? [
              {
                label: config.label
                  ? `Learn a control for "${ config.label }"`
                  : "Learn a control",
                icon: Crosshair,
                onClick: () => {
                  // Order matters: MIDI has to be switched on BEFORE
                  // listening, or the handler never requests access, no CC
                  // is ever published, and the knob turns into nothing.
                  void armLearnForField(
                    getValues,
                    setValue,
                    registeredName
                  );
                  learn.arm();
                }
              }
            ]
            : [] ),
          {
            separator: true
          } as const,
          ...quickAddKinds.map( ( kind ) => ( {
            label: config.label
              ? `Add a ${ ITEM_META[ kind ].label.toLowerCase() } for "${ config.label }"`
              : `Add a ${ ITEM_META[ kind ].label.toLowerCase() } for this control`,
            icon: ITEM_META[ kind ].Icon,
            onClick: () => addHudElementForControl(
              getValues,
              setValue,
              registeredName,
              config,
              kind
            )
          } ) )
        ] }
      />
    )}
    {/* In the gutter, clear of every kind of control. A group says it in its
        own header instead: a band runs edge to edge and has no gutter. */}
    {exclusion?.isLeftOut && config.component !== "nested-object" && (
      <span
        title="Left out of the breakdown"
        className="absolute -left-2.5 top-3.5 md:top-2"
      >
        {leftOutIcon}
      </span>
    )}
    {node}
  </div> );

  if ( config.component === "checkbox" ) {
    return withInactive( withContextMenu( <>
      <div className="flex min-h-10 md:min-h-0 items-center justify-between gap-2 py-1 md:py-0.5">
        {config.label && !hideLabel && (
          <label
            htmlFor={ registeredName }
            className={ clsx(
              "min-w-0 flex-1 cursor-pointer select-none truncate",
              isModified ? "font-medium" : "text-gray-400"
            ) }
          >
            {config.label}
          </label>
        )}

        <span className="flex shrink-0 items-center gap-1">
          {isModified && (
            <button
              type="button"
              onClick={ handleReset }
              tabIndex={ -1 }
              title="Reset to saved value"
              className={ CONTROL_RESET_BUTTON_CLASS }
            >
              <RotateCcw className="h-3.5 w-3.5 md:h-3 md:w-3" />
            </button>
          )}

          {/* Driven: the switch shows the live state, so the row also
                names both — live first, then the base a click edits. */}
          {driven && (
            <span className="flex items-center gap-1 font-mono tabular-nums">
              <LiveBindingValue
                target={ driven.target }
                labels={ [
                  "off",
                  "on"
                ] }
                fallback={ currentValue ? "on" : "off" }
                className="text-foreground"
              />
              <span className="text-label">· {currentValue ? "on" : "off"}</span>
            </span>
          )}

          {bindingAffordance}

          <label htmlFor={ registeredName } className="cursor-pointer">
            {renderInput()}
          </label>
        </span>
      </div>

      {!!error && (
        <p className="text-red-500 mt-1">{errorMessage}</p>
      )}
    </> ) );
  }

  // Components whose label can't live inside the control itself: the vector
  // pads and the asset pickers keep the classic label row above. Everything
  // else renders its label inline (bar segment or card header).
  const needsOuterLabel =
    isVectorPad ||
    config.component === "image" ||
    config.component === "images-stack" ||
    config.component === "asset" ||
    config.component === "asset-stack";

  return withInactive( withContextMenu( <>
    {needsOuterLabel &&
        config.label &&
        !hideLabel && (
      <div className="flex min-w-0 items-center justify-between gap-1">
        <div className="flex min-w-0 items-center gap-1">
          <label
            htmlFor={ registeredName }
            className={ `select-none truncate ${
              isModified
                ? "font-medium"
                : "text-gray-400"
            }` }
          >
            {config.label}
          </label>
          {isModified && (
            <button
              type="button"
              onClick={ handleReset }
              tabIndex={ -1 }
              title="Reset to saved value"
              className={ `shrink-0 ${ CONTROL_RESET_BUTTON_CLASS }` }
            >
              <RotateCcw className="h-3.5 w-3.5 md:h-3 md:w-3" />
            </button>
          )}
        </div>
        {/* The pad's per-field actions, as one cluster: redraw the pair
              (or triple), then modulate it. Both are hidden with the label
              (an item-list row passes hideLabel), which is where the pad has
              no room for them anyway. */}
        {isVectorPad && (
          <div className="flex shrink-0 items-center gap-1">
            <RandomizeFieldButton
              name={ registeredName }
              config={ config }
            />
            {bindingAffordance}
          </div>
        )}
      </div>
    )}

    {inlineBinding && config.component === "palette-picker" ? (
    // The picker unfolds a grid under its bar: the pastille is pinned to
    // the top of the row, level with the bar, not centred on the grid.
      <div className="flex items-start gap-1.5">
        <div className="min-w-0 flex-1">{renderInput()}</div>
        {bindingAffordance}
      </div>
    ) : inlineBinding ? (
      <div className="flex items-center gap-1.5">
        <div className="min-w-0 flex-1">{renderInput()}</div>
        {bindingAffordance}
      </div>
    ) : (
      renderInput()
    )}

    {/* Display validation errors */}
    {!!error && (
      <p className="text-red-500 mt-1">{errorMessage}</p>
    )}
  </> ) );
}
