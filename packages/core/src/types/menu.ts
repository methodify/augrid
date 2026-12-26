import type { GridApi } from './api.js';
import type { IColumn } from './column.js';
import type { IRowNode } from './rowNode.js';
import type { PivotCellContext } from './pivot.js';

/**
 * Built-in context menu items, usable in `getContextMenuItems` results. Consecutive, leading, and
 * trailing separators are removed.
 */
export type DefaultMenuItem =
  | 'copy'
  | 'copyWithHeaders'
  | 'cut'
  | 'paste'
  | 'pinSubMenu'
  | 'expandAll'
  | 'contractAll'
  | 'csvExport'
  | 'separator';

/** A custom context menu item. */
export interface MenuItemDef<TData = unknown> {
  /** Display text. Plain text only: HTML is not interpreted. */
  name: string;
  /**
   * Called when the user activates the item, after the menu closes. Ignored when `subMenu` is set.
   */
  action?: () => void;
  /** Show the item but block activation. Default: `false`. */
  disabled?: boolean;
  /** Short text or emoji shown in the leading icon slot. */
  icon?: string;
  /**
   * Shortcut hint, right-aligned. Display only: the menu binds no keys. Not shown when `subMenu` is
   * set.
   */
  shortcut?: string;
  /** Show a check mark in the icon slot, in place of `icon`. Default: `false`. */
  checked?: boolean;
  /** Extra class names for the item element, separated by spaces. */
  cssClass?: string;
  /** Nested items. The item opens a submenu instead of running an action. */
  subMenu?: (DefaultMenuItem | MenuItemDef<TData>)[];
}

/** Params for `getContextMenuItems`. */
export interface GetContextMenuItemsParams<TData = unknown> {
  /** Grid API. */
  api: GridApi<TData>;
  /** The `context` grid option. */
  context: unknown;
  /** Row the menu was opened on. */
  node?: IRowNode<TData>;
  /** Column the menu was opened on. */
  column?: IColumn<TData>;
  /** Id of the column the menu was opened on. */
  colId?: string;
  /** Stored cell value. */
  value?: unknown;
  /** Displayed row index, or the index within the band for a pinned row. */
  rowIndex?: number;
  /** Group and pivot coordinates of the cell, when it has any. */
  pivot?: PivotCellContext<TData>;
  /** Items the grid shows by default for this cell. */
  defaultItems: DefaultMenuItem[];
}

/**
 * Returns the context menu items for a cell. Return an empty array to show the browser menu
 * instead.
 */
export type GetContextMenuItems<TData = unknown> = (
  params: GetContextMenuItemsParams<TData>,
) => (DefaultMenuItem | MenuItemDef<TData>)[];
