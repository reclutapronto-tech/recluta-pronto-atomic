import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const Welcome = () => (
  <Card>
    <CardHeader className="px-4">
      <CardTitle>Recluta Pronto</CardTitle>
    </CardHeader>
    <CardContent className="px-4">
      <p className="text-sm mb-4">
        Sistema de reclutamiento industrial. Las empresas y vacantes se
        actualizan a diario.
      </p>
      <p className="text-sm">
        Los reclutadores consultan el catálogo de vacantes y registran a sus
        candidatos. La coordinación supervisa el reclutamiento.
      </p>
    </CardContent>
  </Card>
);
