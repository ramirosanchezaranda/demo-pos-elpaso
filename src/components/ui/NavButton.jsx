import React from 'react';
import { cn } from '../../lib/utils';
import { TooltipWrapper } from './Tooltip';

/**
 * Botón de navegación entre páginas con tooltip explicativo
 */
export const NavButton = ({ 
  page, 
  currentPage, 
  icon: IconComp, 
  label, 
  onClick,
  tooltip,
  badge
}) => {
  const isActive = currentPage === page;
  
  const button = (
    <button
      onClick={onClick}
      className={cn(
        "relative flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 px-3 sm:px-4 py-2.5 rounded-lg font-medium text-xs sm:text-sm transition-all duration-200",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
        "active:scale-[0.98]",
        isActive
          ? "bg-primary text-primary-foreground shadow-md"
          : "bg-card text-card-foreground border border-border hover:bg-accent hover:text-accent-foreground hover:border-accent-foreground/20 hover:-translate-y-0.5 hover:shadow-sm"
      )}
      aria-label={label}
      aria-current={isActive ? "page" : undefined}
    >
      <IconComp className={cn(
        "w-5 h-5 sm:w-4 sm:h-4 transition-transform",
        isActive && "animate-bounce-subtle"
      )} />
      <span className="leading-none">{label}</span>
      
      {/* Badge opcional para notificaciones */}
      {badge && (
        <span className="absolute -top-1 -right-1 h-4 w-4 flex items-center justify-center text-[10px] font-bold bg-destructive text-destructive-foreground rounded-full animate-pulse-subtle">
          {badge > 99 ? '99+' : badge}
        </span>
      )}
    </button>
  );

  if (tooltip) {
    return (
      <TooltipWrapper content={tooltip} side="bottom">
        {button}
      </TooltipWrapper>
    );
  }

  return button;
};
