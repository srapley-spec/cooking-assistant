import type { ComponentChildren } from 'preact';
import type { RecipeSection, RecipeViewModel } from '../recipe/recipe-view-model.ts';
import { AllergenFootnotes, AllergenTags } from './allergen-tags.tsx';
import { Card } from './card.tsx';
import { EquipmentNeeded } from './equipment-needed.tsx';
import { IngredientList } from './ingredient-list.tsx';
import { MethodList } from './method-list.tsx';
import './recipe-details.css';
import { TagRow } from './status-flag.tsx';
import { Caption, Label, SectionTitle } from './text.tsx';

function IngredientsAndMethod({ groups, stages }: Pick<RecipeSection, 'groups' | 'stages'>) {
  const lists = [
    { title: 'Ingredients', shown: groups.length > 0, list: <IngredientList groups={groups} /> },
    { title: 'Method', shown: stages.length > 0, list: <MethodList stages={stages} /> },
  ];
  return (
    <div class="recipe__columns">
      {lists
        .filter(({ shown }) => shown)
        .map(({ title, list }) => (
          <section key={title} class="recipe__section">
            <Label>{title}</Label>
            {list}
          </section>
        ))}
    </div>
  );
}

function Part({ part }: { part: RecipeSection }) {
  return (
    <section class="recipe__section" id={part.id}>
      <SectionTitle>
        <a href={part.href}>{part.name}</a>
      </SectionTitle>
      {part.note && <Caption>{part.note}</Caption>}
      <IngredientsAndMethod {...part} />
    </section>
  );
}

function Choices({ choices }: Pick<RecipeViewModel, 'choices'>) {
  return (
    <>
      {choices.map(({ label, options }) => (
        <Card key={label}>
          <Label>{label}</Label>
          <ul class="recipe__options">
            {options.map((option) => (
              <li key={option.label}>
                {option.label}
                {option.detail && <Caption>{option.detail}</Caption>}
              </li>
            ))}
          </ul>
        </Card>
      ))}
    </>
  );
}

function Gaps({ gaps }: Pick<RecipeViewModel, 'gaps'>) {
  if (gaps.length === 0) return null;
  return (
    <Card>
      <Label>Not recorded yet</Label>
      <ul class="recipe__gaps">
        {gaps.map((gap) => (
          <li key={gap}>{gap}</li>
        ))}
      </ul>
    </Card>
  );
}

function Source({ source }: Pick<RecipeViewModel, 'source'>) {
  return (
    <section>
      <Label>Where it came from</Label>
      <p>{source.url ? <a href={source.url}>{source.text}</a> : source.text}</p>
      {source.note && <Caption>{source.note}</Caption>}
    </section>
  );
}

interface RecipeDetailsProps {
  recipe: RecipeViewModel;
  /** Drawn in place of the equipment, by a page that a script fills in later. */
  equipment?: ComponentChildren;
}

/** Everything about one recipe, below its title. The app and the generated page both draw this. */
export function RecipeDetails({ recipe, equipment }: RecipeDetailsProps) {
  return (
    <div class="recipe">
      {recipe.summary && <p>{recipe.summary}</p>}
      <TagRow tags={recipe.facts} />
      <AllergenTags allergens={recipe.allergens} />
      {recipe.contains && (
        <Card tone="safety">
          <Label tone="safety">Check before serving</Label>
          <p>{recipe.contains}</p>
        </Card>
      )}
      <Choices choices={recipe.choices} />
      {equipment ?? <EquipmentNeeded needed={recipe.equipment} />}
      <IngredientsAndMethod {...recipe} />
      {recipe.parts.map((part) => (
        <Part key={part.id} part={part} />
      ))}
      <AllergenFootnotes allergens={recipe.allergens} />
      <Gaps gaps={recipe.gaps} />
      <Source source={recipe.source} />
    </div>
  );
}
