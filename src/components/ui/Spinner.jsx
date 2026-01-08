import * as React from "react";
import { cn } from "../../lib/utils";
import { cva } from "class-variance-authority";

const spinnerVariants = cva(
  "animate-spin rounded-full border-2 border-current border-t-transparent",
  {
    variants: {
      size: {
        sm: "h-4 w-4",
        default: "h-6 w-6",
        lg: "h-8 w-8",
        xl: "h-12 w-12",
      },
    },
    defaultVariants: {
      size: "default",
    },
  }
);

const Spinner = React.forwardRef(({ className, size, ...props }, ref) => (
  <div
    ref={ref}
    className={cn(spinnerVariants({ size }), className)}
    role="status"
    aria-label="Cargando..."
    {...props}
  >
    <span className="sr-only">Cargando...</span>
  </div>
));
Spinner.displayName = "Spinner";

// Skeleton para loading states
const Skeleton = React.forwardRef(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn(
      "animate-pulse rounded-md bg-muted",
      className
    )}
    {...props}
  />
));
Skeleton.displayName = "Skeleton";

// Loading overlay
const LoadingOverlay = ({ isLoading, children, text = "Cargando..." }) => {
  if (!isLoading) return children;
  
  return (
    <div className="relative">
      {children}
      <div className="absolute inset-0 bg-background/80 backdrop-blur-sm flex items-center justify-center z-50 rounded-lg">
        <div className="flex flex-col items-center gap-2">
          <Spinner size="lg" className="text-primary" />
          <span className="text-sm text-muted-foreground">{text}</span>
        </div>
      </div>
    </div>
  );
};

export { Spinner, Skeleton, LoadingOverlay, spinnerVariants };
