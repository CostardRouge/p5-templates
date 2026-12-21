// Find the control behind a parameter path in a sketch's form configuration.
// Pure — no p5 / DOM dependency.

function isPlainObject( value ) {
  return value != null && typeof value === "object" && !Array.isArray( value );
}

// What stands under one field: a nested object's fields, or — for a
// conditional group — its type selector and the fields of the branch in play.
// Without the value that says which branch, any branch carrying the key will
// do: they describe the same parameter.
function childOf(
  config, key, value
) {
  if ( config?.component !== "conditional-group" ) {
    return config?.fields?.[ key ];
  }

  if ( key === config.conditionalOn ) {
    return {
      label: config.label,
      ...config.typeSelector,
      component: "select"
    };
  }

  const branch = config.configs?.[ value?.[ config.conditionalOn ] ];

  return branch?.[ key ] ??
    Object.values( config.configs ?? {} ).find( ( fields ) => fields?.[ key ] )?.[ key ];
}

/**
 * Resolve a dotted path inside a form configuration. Returns the FieldConfig
 * or undefined. `values` — the settings themselves — picks the branch of a
 * conditional group.
 */
export function formConfigAt(
  formConfiguration, path, values
) {
  if ( !isPlainObject( formConfiguration ) ) {
    return undefined;
  }

  const [
    first,
    ...rest
  ] = String( path ).split( "." );

  let config = formConfiguration[ first ];
  let value = values?.[ first ];

  for ( const segment of rest ) {
    config = childOf(
      config,
      segment,
      value
    );

    if ( !config ) {
      return undefined;
    }

    value = value?.[ segment ];
  }

  return config || undefined;
}
