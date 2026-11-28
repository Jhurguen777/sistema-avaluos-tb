"use client"

/**
 * Horizontal Progress Stepper del wizard de avalúos.
 *
 * Nodos circulares unidos por una línea conectora horizontal, con la etiqueta
 * de cada paso debajo del nodo. Tres estados:
 *  - Completado: círculo verde (emerald-500) con ✓ blanco; conector hacia el
 *    siguiente paso también verde. Clicable para volver atrás.
 *  - Activo: círculo azul vibrante (blue-600) con el número en blanco, glow
 *    exterior y etiqueta en negrita azul.
 *  - Pendiente: círculo gris adaptado al tema oscuro (slate-800 + borde
 *    slate-600) con número gris y conector gris.
 *
 * Responsivo: en móvil se ven los nodos + conector y solo la etiqueta del
 * paso activo; en sm+ se ven las 11 etiquetas. Sin scroll horizontal: los
 * nodos se distribuyen equitativamente al ancho disponible.
 */

import { Check } from "lucide-react"

export interface StepperStep {
  id: number
  name: string
}

interface StepperHorizontalProps {
  steps: StepperStep[]
  currentStep: number
  /** Click en un paso completado para volver atrás */
  onStepClick?: (id: number) => void
}

export function StepperHorizontal({ steps, currentStep, onStepClick }: StepperHorizontalProps) {
  return (
    <ol className="flex w-full items-start">
      {steps.map((step, idx) => {
        const completado = step.id < currentStep
        const activo = step.id === currentStep
        return (
          <li key={step.id} className="flex flex-1 items-start last:flex-none">
            {/* Nodo + etiqueta debajo */}
            <div className="flex flex-col items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => completado && onStepClick?.(step.id)}
                disabled={!completado}
                aria-current={activo ? "step" : undefined}
                title={step.name}
                className={`flex w-8 h-8 sm:w-10 sm:h-10 rounded-full items-center justify-center text-xs sm:text-sm font-bold transition-all ${
                  completado
                    ? "bg-emerald-500 text-white border border-emerald-500 hover:bg-emerald-600 cursor-pointer"
                    : activo
                    ? "bg-blue-600 text-white shadow-[0_0_14px_rgba(37,99,235,0.55)] ring-2 ring-blue-500/30"
                    : "bg-slate-800 text-slate-500 border border-slate-600"
                }`}
              >
                {completado ? <Check className="w-4 h-4 sm:w-5 sm:h-5" /> : step.id}
              </button>
              <span
                className={`text-[10px] sm:text-xs leading-tight text-center max-w-[80px] sm:max-w-[100px] ${
                  activo ? "block font-bold text-blue-500" : completado ? "hidden sm:block text-slate-300" : "hidden sm:block text-slate-500"
                }`}
              >
                {step.name}
              </span>
            </div>

            {/* Línea conectora hacia el siguiente paso */}
            {idx < steps.length - 1 && (
              <div
                aria-hidden
                className={`h-1 flex-1 min-w-2 rounded mt-[14px] sm:mt-[18px] ml-1.5 mr-1.5 sm:ml-2.5 sm:mr-2.5 ${
                  completado ? "bg-emerald-500" : "bg-slate-700"
                }`}
              />
            )}
          </li>
        )
      })}
    </ol>
  )
}
