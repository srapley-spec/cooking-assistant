/** Run by every generated recipe page. Without it the page is still complete. */
import { render } from 'preact';
import '../styles/index.ts';
import { browserServices } from '../browser-services.ts';
import { ACTIONS_PLACE, recipeAt } from './actions-place.ts';
import { fillEquipmentPlace } from './equipment-place.tsx';
import { RecipePageActions } from './recipe-page-actions.tsx';

const services = browserServices();
const place = document.getElementById(ACTIONS_PLACE);
if (place) render(<RecipePageActions services={services} recipe={recipeAt(place)} />, place);
fillEquipmentPlace(services);
