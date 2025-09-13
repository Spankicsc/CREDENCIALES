import { useEffect, useState } from "react";
import { Settings, CheckCircle, Loader2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";

interface ProgressSectionProps {
  onComplete: () => void;
}

export default function ProgressSection({ onComplete }: ProgressSectionProps) {
  const [progress, setProgress] = useState(0);
  const [currentStep, setCurrentStep] = useState(0);

  // Mock progress simulation
  useEffect(() => {
    const steps = [
      "Ana García López",
      "Carlos Martínez",
      "María Rodríguez"
    ];

    const interval = setInterval(() => {
      setProgress(prev => {
        if (prev >= 100) {
          clearInterval(interval);
          setTimeout(onComplete, 1000);
          return 100;
        }
        return prev + 33.33;
      });
      
      setCurrentStep(prev => Math.min(prev + 1, steps.length));
    }, 1500);

    return () => clearInterval(interval);
  }, [onComplete]);

  const steps = [
    { name: "Ana García López", completed: currentStep > 0 },
    { name: "Carlos Martínez", completed: currentStep > 1 },
    { name: "María Rodríguez", completed: currentStep > 2 }
  ];

  return (
    <section className="mb-8">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center">
            <Settings className="mr-2 text-primary" />
            Creando Credenciales
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <span className="text-sm text-gray-600">Progreso general</span>
              <span className="text-sm font-medium text-gray-900">
                {currentStep} de {steps.length}
              </span>
            </div>
            
            <Progress value={progress} className="h-3" />
            
            <div className="space-y-2">
              {steps.map((step, index) => (
                <div
                  key={index}
                  className={`flex items-center justify-between py-2 px-3 rounded-lg ${
                    step.completed
                      ? "bg-green-50"
                      : index === currentStep
                      ? "bg-blue-50"
                      : "bg-gray-50"
                  }`}
                >
                  <span
                    className={`text-sm ${
                      step.completed
                        ? "text-green-700"
                        : index === currentStep
                        ? "text-blue-700"
                        : "text-gray-700"
                    }`}
                  >
                    {step.name}
                  </span>
                  {step.completed ? (
                    <CheckCircle className="text-green-500 h-5 w-5" />
                  ) : index === currentStep ? (
                    <Loader2 className="text-blue-500 h-5 w-5 animate-spin" />
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>
    </section>
  );
}
