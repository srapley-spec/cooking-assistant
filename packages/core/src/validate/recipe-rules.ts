/** The rules about one recipe that a JSON Schema cannot express. */
import { repeated } from '../lookup.ts';
import { duration } from '../minutes.ts';
import type { Problem } from '../problem.ts';
import type { Recipe, Step, When } from '../types.ts';

type Rule = (recipe: Recipe) => Problem[];

const ids = (items: readonly { id: string }[] | undefined) => (items ?? []).map(({ id }) => id);

const eachStep =
  (rule: (step: Step, recipe: Recipe, index: number) => Problem[]): Rule =>
  (recipe) =>
    recipe.steps.flatMap((step, index) =>
      rule(step, recipe, index).map(({ path, message }) => ({
        path: [`steps/${index}`, path].filter(Boolean).join('/'),
        message,
      })),
    );

const uniqueIds: Rule = (recipe) => {
  const lists = {
    steps: ids(recipe.steps),
    ingredients: ids(recipe.ingredients),
    choices: ids(recipe.choices),
    stages: ids(recipe.stages),
    parts: (recipe.parts ?? []).map((part) => part.recipe),
    ...Object.fromEntries(
      (recipe.choices ?? []).map(({ options }, index) => [
        `choices/${index}/options`,
        ids(options),
      ]),
    ),
  };
  return Object.entries(lists).flatMap(([path, list]) =>
    repeated(list).map((id) => ({ path, message: `"${id}" is used more than once` })),
  );
};

const doesNotNameItself: Rule = (recipe) =>
  (recipe.parts ?? []).some((part) => part.recipe === recipe.id)
    ? [{ path: 'parts', message: 'a recipe cannot contain itself' }]
    : [];

function whenProblems(when: When | undefined, recipe: Recipe): Problem[] {
  return Object.entries(when ?? {}).flatMap(([choiceId, optionId]) => {
    const choice = recipe.choices?.find(({ id }) => id === choiceId);
    const path = `when/${choiceId}`;
    if (!choice) return [{ path, message: `there is no choice "${choiceId}"` }];
    if (ids(choice.options).includes(optionId)) return [];
    return [{ path, message: `"${choiceId}" has no option "${optionId}"` }];
  });
}

const ingredientChoicesExist: Rule = (recipe) =>
  recipe.ingredients.flatMap(({ when }, index) =>
    whenProblems(when, recipe).map(({ path, message }) => ({
      path: `ingredients/${index}/${path}`,
      message,
    })),
  );

const stepReferencesExist = eachStep((step, recipe) => {
  const missing = (path: string, kind: string, wanted: string[], known: string[]) =>
    wanted
      .filter((id) => !known.includes(id))
      .map((id) => ({ path, message: `there is no ${kind} "${id}"` }));
  const after = step.after ?? [];
  const parts = (recipe.parts ?? []).map((part) => part.recipe);
  const inParts = after.filter((id) => id.includes('/')).map((id) => id.split('/')[0] ?? '');
  return [
    ...whenProblems(step.when, recipe),
    ...missing('stage', 'stage', step.stage ? [step.stage] : [], ids(recipe.stages)),
    ...missing('uses', 'ingredient', step.uses ?? [], ids(recipe.ingredients)),
    ...missing(
      'after',
      'step',
      after.filter((id) => !id.includes('/')),
      ids(recipe.steps),
    ),
    ...missing('after', 'part', inParts, parts),
  ];
});

/** Shares that come to all of it, give or take what a fraction written to three places loses. */
const ALL_OF_IT = 1.001;

/** A step's own share is of something it uses that has an amount. */
const sharesAreOfSomething = eachStep((step, recipe) =>
  Object.keys(step.takes ?? {}).flatMap((id) => {
    if (!step.uses?.includes(id)) {
      return [{ path: 'takes', message: `"${id}" is not in this step's uses` }];
    }
    const ingredient = recipe.ingredients.find((one) => one.id === id);
    return ingredient?.quantity === undefined
      ? [{ path: 'takes', message: `"${id}" has no quantity to take a share of` }]
      : [];
  }),
);

/**
 * The shares of one thing are no more than all of it. A repeated step's share is for its batches
 * together, so it counts once. Steps for some people only take the same food as the steps for the
 * others, so only steps for everybody are added up.
 */
const sharesAddUp: Rule = (recipe) =>
  recipe.ingredients.flatMap(({ id }) => {
    const takers = recipe.steps.flatMap((step, index) =>
      step.takes?.[id] === undefined || step.when ? [] : [{ index, taken: step.takes[id] }],
    );
    const total = takers.reduce((sum, { taken }) => sum + taken, 0);
    const [first] = takers;
    return first && total > ALL_OF_IT
      ? [{ path: `steps/${first.index}/takes`, message: `the steps take more than all of "${id}"` }]
      : [];
  });

const rangesAreInOrder = eachStep((step) =>
  (['minutes', 'activeMinutes'] as const).flatMap((path) => {
    const { min, max } = duration(step[path] ?? 0);
    return min > max
      ? [{ path, message: `the shortest time, ${min}, is above the longest, ${max}` }]
      : [];
  }),
);

const timersHaveLength = eachStep((step) => {
  if (step.kind !== 'fixed' && step.kind !== 'probe') return [];
  return duration(step.minutes ?? 0).planned > 0
    ? []
    : [{ path: 'minutes', message: 'a timer must be longer than 0 minutes' }];
});

const holdsCanBeKept = eachStep(({ minutes, maxMinutes }) => {
  const least = duration(minutes ?? 0).planned;
  if (maxMinutes === undefined || maxMinutes >= least) return [];
  return [
    {
      path: 'maxMinutes',
      message: `the longest hold, ${maxMinutes}, is below its minimum, ${least}`,
    },
  ];
});

const targetsAreSafe = eachStep((step) =>
  (step.probes ?? []).flatMap(({ target, safeMinimum }, index) =>
    target !== undefined && safeMinimum !== undefined && target < safeMinimum
      ? [
          {
            path: `probes/${index}/target`,
            message: `${target} is below the safe minimum of ${safeMinimum}`,
          },
        ]
      : [],
  ),
);

/** A probe is known by its place, so an adaptation cannot swap a safer one for another. */
const placesAreClear = eachStep(({ probes = [] }) =>
  repeated(probes.map(({ place }) => place)).map((place) => ({
    path: 'probes',
    message: `two probes are in the same place, "${place}"`,
  })),
);

/** A batch is a run of neighbouring steps, and a recipe has at most one, so its yield is clear. */
const batchesAreClear: Rule = (recipe) => {
  const repeats = recipe.steps.flatMap(({ repeat }, index) => (repeat ? [{ repeat, index }] : []));
  const more = repeats.slice(1).map(({ index }) => ({
    path: `steps/${index}/repeat`,
    message: 'a recipe can repeat only one run of steps',
  }));
  return repeats.slice(0, 1).flatMap(({ repeat, index }) => {
    const members = repeat.with ?? [];
    const next = recipe.steps.slice(index + 1, index + 1 + members.length);
    const inOrder =
      next.length === members.length && next.every(({ id }, at) => id === members[at]);
    const anchored = next.some(({ anchor }) => anchor);
    const path = `steps/${index}/repeat/with`;
    return [
      ...(inOrder
        ? []
        : [{ path, message: 'must list the steps straight after this one, in order' }]),
      ...(anchored ? [{ path, message: 'a repeated step cannot have its own anchor' }] : []),
      ...more,
    ];
  });
};

/** `ahead` is a choice, so it cannot also have a time of its own, or be what cooks the food. */
const aheadIsAChoice = eachStep(({ ahead, anchor, kind, sears }) => {
  if (ahead === undefined) return [];
  return [
    ...(anchor
      ? [{ path: 'ahead', message: 'a step with an anchor is not done ahead by choice' }]
      : []),
    ...(kind === 'probe' || sears
      ? [{ path: 'ahead', message: 'a step that cooks or sears by temperature is not done ahead' }]
      : []),
  ];
});

const onlyIsForPrep = eachStep(({ anchor }) =>
  anchor?.only && anchor.to === 'serve'
    ? [{ path: 'anchor/only', message: 'is for the day before or the morning' }]
    : [],
);

const RULES: readonly Rule[] = [
  uniqueIds,
  doesNotNameItself,
  ingredientChoicesExist,
  stepReferencesExist,
  sharesAreOfSomething,
  sharesAddUp,
  rangesAreInOrder,
  timersHaveLength,
  holdsCanBeKept,
  targetsAreSafe,
  placesAreClear,
  batchesAreClear,
  aheadIsAChoice,
  onlyIsForPrep,
];

export const recipeRules = (recipe: Recipe): Problem[] => RULES.flatMap((rule) => rule(recipe));

/** Every step named as `part/step` exists in that part. */
export const partStepsExist = (recipe: Recipe, part: (id: string) => Recipe | undefined) =>
  eachStep((step) =>
    (step.after ?? []).flatMap((reference) => {
      const [partId = '', stepId] = reference.split('/');
      const found = stepId === undefined ? undefined : part(partId);
      if (!found || found.steps.some(({ id }) => id === stepId)) return [];
      return [{ path: 'after', message: `"${partId}" has no step "${stepId ?? ''}"` }];
    }),
  )(recipe);
