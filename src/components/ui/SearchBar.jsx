import React from 'react';
import { Search, X } from 'lucide-react';
import { cn } from '../../lib/utils';
import { TooltipWrapper } from './Tooltip';

/**
 * Barra de búsqueda mejorada con accesibilidad
 */
export const SearchBar = ({ 
  value, 
  onChange, 
  placeholder = "Buscar...", 
  className = "",
  tooltip = "Escribe para buscar productos, códigos de barra o categorías",
  onClear,
  autoFocus = false
}) => {
  const handleClear = () => {
    onChange('');
    onClear?.();
  };

  return (
    <TooltipWrapper content={tooltip} side="bottom">
      <div className={cn("relative group", className)}>
        <Search className={cn(
          "absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 transition-colors",
          value ? "text-primary" : "text-muted-foreground group-focus-within:text-primary"
        )} />
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoFocus={autoFocus}
          className={cn(
            "w-full pl-10 pr-10 py-2.5 text-sm rounded-lg",
            "border border-input bg-background",
            "placeholder:text-muted-foreground",
            "focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:border-transparent",
            "transition-all duration-200",
            "hover:border-ring/50"
          )}
          aria-label={placeholder}
        />
        
        {/* Botón para limpiar búsqueda */}
        {value && (
          <button
            onClick={handleClear}
            className={cn(
              "absolute right-3 top-1/2 transform -translate-y-1/2 p-0.5 rounded-full",
              "text-muted-foreground hover:text-foreground hover:bg-muted",
              "transition-all duration-150",
              "focus:outline-none focus:ring-2 focus:ring-ring"
            )}
            aria-label="Limpiar búsqueda"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
    </TooltipWrapper>
  );
};

