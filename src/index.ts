import { http, storage } from 'dupin';
import { createTranslateExtension } from './extension.js';

const extension = createTranslateExtension({ http, storage });

export const search = extension.search;
export const actions = extension.actions;
export const views = extension.views;
