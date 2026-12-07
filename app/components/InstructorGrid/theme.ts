import { createPart, themeQuartz } from 'ag-grid-community';
// Colors match the app's design tokens in app/globals.css (cream, sand, teal).
export const instructorGridTheme = themeQuartz
  .withPart(
    createPart({
      feature: 'instructorSelectSpacing',
      css: `
    .ag-picker-field-wrapper {
      min-height: var(--ag-input-height);
      padding-inline: 12px;
      gap: 12px;
    }
    .ag-picker-field-icon {
      flex: 0 0 16px;
    }
    .ag-picker-field-wrapper:focus-visible {
      outline: 2px solid #5ab0c8;
      outline-offset: 2px;
    }
  `,
    })
  )
  .withParams({
    fontFamily: 'inherit',
    fontSize: 14,
    backgroundColor: '#fffcf6',
    foregroundColor: '#000000',
    oddRowBackgroundColor: '#faf5ec',
    rowHoverColor: '#e4f3f7',
    selectedRowBackgroundColor: '#d3ecf2',
    headerBackgroundColor: '#f1e8da',
    headerTextColor: '#000000',
    headerFontWeight: 600,
    headerRowBorder: { color: '#e3d6c1', width: 1 },
    borderColor: '#e3d6c1',
    wrapperBorderRadius: 12,
    rowBorder: { color: '#efe5d6', width: 1 },
    columnBorder: false,
    inputHeight: 34,
    inputPaddingStart: 12,
    inputFocusBorder: { color: '#5ab0c8', width: 1 },
    inputFocusShadow: '0 0 0 2px #5ab0c8',
    inputDisabledBackgroundColor: '#f1e8da',
    inputDisabledTextColor: '#6b625a',
    inputInvalidBorder: { color: '#dc2626', width: 1 },
    pickerButtonBorder: { color: '#e3d6c1', width: 1 },
    pickerButtonBorderRadius: 8,
    pickerButtonFocusBorder: { color: '#5ab0c8', width: 1 },
    pickerButtonBackgroundColor: '#fffcf6',
    iconSize: 16,
    inputBorderRadius: 8,
    inputBorder: { color: '#e3d6c1', width: 1 },
    inputBackgroundColor: '#fffcf6',
    accentColor: '#3f93ab',
  });
